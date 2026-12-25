#include "eagle.h"

#include "../../core/prims.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals::eagle {

using namespace birds;
using namespace bird_clips;

namespace {

const Vec3 X(1, 0, 0), UP(0, 1, 0);

// ---- the four builds -------------------------------------------------------------------------------------------------------------------------------
struct Build { BirdJoints joints; BirdWays ways; };
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    // heavy in the breast, upright, no neck to speak of
    {"eagle", {
      .joints = {
        .body = {0.51, -0.02}, .hips = {0.42, -0.12}, .chest = {0.6, 0.07}, .neck = {{0.705, 0.115}, {0.76, 0.135}}, .head = {0.81, 0.15}, .jaw = {0.805, 0.2}, .beak = {0.752, 0.352}, .eye = {0.0525, 0.852, 0.222},
        .tail = {{0.37, -0.2}, {0.1, -0.39}},
        .leg = {.x = 0.092, .foot = 0.106, .hip = {0.39, -0.03}, .knee = {0.3, 0.06}, .hock = {0.15, -0.025}, .ball = {0.029, 0.025}},
        .toes = {{"In", {0.105, -32}}, {"Mid", {0.135, 2}}, {"Out", {0.112, 38}}, {"Back", {0.085, 178}}},
        .wing = {.x = {0.1, 0.156, 0.144, 0.13}, .shoulder = {0.66, 0.095}, .elbow = {0.45, -0.1}, .wrist = {0.61, 0.125}, .tip = {0.415, -0.01}, .lie = Five{-50, -47, -47, -50, -52}},
      },
      .ways = {.bob = 0, .waddle = 2.4, .legs = "behind", .neck = 0.35, .open = {.arm = -20, .fore = 24, .hand = -4, .quills = {-98, -94, -78, -32, 12}}, .beat = {.up = 56, .down = 40, .fold = 0.62, .rate = 2.2}, .fan = 30},
    }},
    // a bullet: broad shoulders, a small round head, all of it running out to a point behind
    {"falcon", {
      .joints = {
        .body = {0.57, -0.02}, .hips = {0.46, -0.105}, .chest = {0.68, 0.055}, .neck = {{0.785, 0.085}, {0.83, 0.1}}, .head = {0.87, 0.11}, .jaw = {0.867, 0.158}, .beak = {0.822, 0.272}, .eye = {0.052, 0.908, 0.182},
        .tail = {{0.4, -0.17}, {0.1, -0.32}},
        .leg = {.x = 0.088, .foot = 0.092, .hip = {0.42, -0.03}, .knee = {0.32, 0.05}, .hock = {0.165, -0.02}, .ball = {0.024, 0.02}},
        .toes = {{"In", {0.105, -30}}, {"Mid", {0.145, 2}}, {"Out", {0.115, 34}}, {"Back", {0.08, 178}}},
        .wing = {.x = {0.105, 0.152, 0.15, 0.1}, .shoulder = {0.745, 0.08}, .elbow = {0.53, -0.09}, .wrist = {0.7, 0.105}, .tip = {0.48, -0.03}, .lie = Five{-42, -38, -35, -36, -37}},
      },
      .ways = {.bob = 0, .waddle = 1.8, .legs = "behind", .neck = 0.25, .open = {.arm = -12, .fore = 34, .hand = -40, .quills = {-98, -95, -88, -72, -52}}, .beat = {.up = 50, .down = 40, .fold = 0.6, .rate = 4}, .fan = 14},
    }},
    // a hunch, a long bare neck in an S, and a big head hung out of it
    {"vulture", {
      .joints = {
        .body = {0.56, -0.03}, .hips = {0.5, -0.14}, .chest = {0.625, 0.08}, .neck = {{0.7, 0.14}, {0.735, 0.205}, {0.795, 0.245}, {0.86, 0.255}}, .head = {0.91, 0.265}, .jaw = {0.902, 0.325}, .beak = {0.832, 0.52}, .eye = {0.045, 0.944, 0.352},
        .tail = {{0.44, -0.24}, {0.2, -0.4}},
        .leg = {.x = 0.1, .foot = 0.11, .hip = {0.46, -0.03}, .knee = {0.36, 0.07}, .hock = {0.19, -0.03}, .ball = {0.028, 0.025}},
        .toes = {{"In", {0.11, -32}}, {"Mid", {0.15, 2}}, {"Out", {0.115, 36}}, {"Back", {0.06, 176}}},
        .wing = {.x = {0.105, 0.165, 0.168, 0.14}, .shoulder = {0.7, 0.085}, .elbow = {0.5, -0.13}, .wrist = {0.63, 0.13}, .tip = {0.45, -0.02}, .lie = Five{-54, -50, -49, -51, -52}},
      },
      .ways = {.bob = 0.25, .waddle = 3, .legs = "behind", .neck = 0.2, .open = {.arm = -16, .fore = 20, .hand = 0, .quills = {-97, -94, -82, -34, 14}}, .beat = {.up = 52, .down = 42, .fold = 0.6, .rate = 1.9}, .fan = 32},
    }},
    // an eagle on a crane's legs
    {"runner", {
      .joints = {
        .body = {0.74, -0.03}, .hips = {0.69, -0.14}, .chest = {0.79, 0.085}, .neck = {{0.875, 0.135}, {0.94, 0.16}, {1.0, 0.165}}, .head = {1.05, 0.17}, .jaw = {1.046, 0.215}, .beak = {0.99, 0.345}, .eye = {0.046, 1.086, 0.235},
        .tail = {{0.68, -0.24}, {0.57, -0.42}, {0.42, -0.62}},
        .leg = {.x = 0.078, .foot = 0.085, .hip = {0.65, -0.03}, .knee = {0.56, 0.055}, .hock = {0.31, -0.025}, .ball = {0.024, 0.02}},
        .toes = {{"In", {0.07, -32}}, {"Mid", {0.095, 2}}, {"Out", {0.075, 36}}, {"Back", {0.045, 176}}},
        .wing = {.x = {0.095, 0.145, 0.146, 0.13}, .shoulder = {0.84, 0.095}, .elbow = {0.695, -0.12}, .wrist = {0.79, 0.13}, .tip = {0.68, -0.03}, .lie = Five{-60, -56, -54, -53, -50}},
      },
      .ways = {.bob = 0.7, .waddle = 0.6, .legs = "behind", .neck = 0.7, .open = {.arm = -18, .fore = 26, .hand = -8, .quills = {-97, -93, -80, -46, -8}}, .beat = {.up = 54, .down = 40, .fold = 0.62, .rate = 2.4}, .fan = 18},
    }},
  };
  return all;
}
double headOf(const Traits& t) { return t.body["head"] * (1 + 0.16 * t.toon); }
BirdJoints jointsOf(const Traits& t) {
  const auto& b = t.body;
  BirdJoints q = BUILDS().at(t.options["build"]).joints;
  // (the beak grows from its corners)
  const double l = b["beak"];
  q.beak = {lerp(q.jaw[0], q.beak[0], l), lerp(q.jaw[1], q.beak[1], l)};
  return shapedBird(q, {.legs = b["legs"], .neck = b["neck"], .tail = b["tail"], .wing = b["wings"], .toes = b["talons"], .head = headOf(t), .wide = 0.5 + 0.5 * b["bulk"], .stance = b["stance"]});
}
struct Face { BirdJoints j; };
const BirdJoints& faceOf(const Traits& t) { return t.kept.get<Face>([&] { return Face{jointsOf(t)}; }).j; }

}  // namespace

// ---- the beak --------------------------------------------------------------------------------------------------------------------------------------
void hooked(Kit& k, const HookOptions& o) {
  const double y0 = o.at[1], z0 = o.at[2], len = o.len, wide = o.wide, hook = o.hook * len, arch = o.arch, cere = o.cere, tip = o.tip;
  const Skin H = k.on("Head"), J = k.on("Jaw");
  constexpr int cols = 12;
  const auto bez = [](double a, double b, double c, double d, double t) { const double s = 1 - t; return a * s * s * s + 3 * b * s * s * t + 3 * c * s * t * t + d * t * t * t; };
  // its back and its cutting edge, side by side from the root to the point: [z, y]
  const auto top = [&](double t) { return V2{z0 + bez(-0.12 * len, 0.5 * len, 1.08 * len, 0.93 * len, t), y0 + bez(o.high, o.high * (1 + 0.28 * arch), o.high * 0.62 * arch, -hook, t)}; };
  const auto low = [&](double t) { return V2{z0 + bez(-0.12 * len, 0.28 * len, 0.74 * len, 0.9 * len, t), y0 + bez(0, -0.02 * len, 0.03 * len, -hook, t) - 0.045 * len * sin(PI * clamp((t - 0.25) / 0.45, 0, 1))}; };
  const auto W = [&](double t) { return wide * pow(max(0.0, 1 - pow(t, 1.7)), 0.8) + 0.0012; };
  const auto shell = [&](std::string_view channel, double a, double b, int n, double fat = 0) {
    Floats P((n + 1) * (cols + 1) * 3), N(P.size());
    for (int i = 0; i <= n; i++) {
      const double t = lerp(a, b, double(i) / n);
      const auto [tz, ty] = top(t);
      const auto [lz, ly] = low(t);
      const double w = W(t) * (1 + fat), end = fat && i == n ? 0.985 : 1;
      for (int j = 0; j <= cols; j++) {
        const double q = (double(j) / cols) * PI, c = cos(q), s = sin(q), v = pow(s, 0.85);
        const int m = (i * (cols + 1) + j) * 3;
        Vec3(sign(c) * pow(abs(c), 0.72) * w * end, lerp(ly, ty, v) + fat * 0.02 * s, lerp(lz, tz, v)).toArray(P, m);
        Vec3(c, 0.8 * s, 0.35 * s + 0.05).toArray(N, m);
      }
    }
    addGrid(k.sink(channel), n + 1, cols + 1, P, [&](int, int) -> const Skin& { return H; }, {.hint = &N});
  };
  if (cere > 0) shell("cere", 0, cere, 6, 0.05);
  shell("beak", max(0.0, cere - 0.04), tip, 9);
  shell("beakTip", tip, 1, 9);
  // the lower one, a trough with a blunt end
  const double L = len * 0.76;
  const auto half = [&](std::string_view channel, double a, double b, int n, double fat = 0) {
    Floats P((n + 1) * (cols + 1) * 3), N(P.size());
    for (int i = 0; i <= n; i++) {
      const double t = lerp(a, b, double(i) / n), e = pow(max(0.0, 1 - pow(t, 3.4)), 0.55), z = z0 + lerp(-0.12 * len, L, t), y = y0 - 0.012 * len * sin(PI * t);
      for (int j = 0; j <= cols; j++) {
        const double q = (double(j) / cols) * PI, c = cos(q), s = sin(q);
        const int m = (i * (cols + 1) + j) * 3;
        Vec3(sign(c) * pow(abs(c), 0.75) * wide * 0.86 * lerp(1, 0.62, t) * e * (1 + fat) + 0.0004 * c, y - pow(s, 1.1) * (o.low * lerp(1, 0.6, t) * e * (1 + fat) + 0.0004), z).toArray(P, m);
        Vec3(c, -s, 0.1).toArray(N, m);
      }
    }
    addGrid(k.sink(channel), n + 1, cols + 1, P, [&](int, int) -> const Skin& { return J; }, {.hint = &N});
  };
  if (cere > 0) half("cere", 0, cere * 0.9, 4, 0.05);
  half("beak", max(0.0, cere * 0.9 - 0.05), 1, 9);
  // what is seen when it opens
  for (int s : {1, -1}) {
    constexpr int n = 10;
    const Skin& skin = s > 0 ? H : J;
    Floats P((n + 1) * 5 * 3), N(P.size());
    for (int i = 0; i <= n; i++) for (int j = 0; j < 5; j++) {
      const double t = double(i) / n, u = j / 2.0 - 1;
      const int m = (i * 5 + j) * 3;
      if (s > 0) {
        const auto [z, y] = low(t * 0.93);
        const double w = W(t * 0.93) * 0.93;
        Vec3(u * w, y + (1 - u * u) * o.high * 0.24 * (1 - t) + 0.001, z).toArray(P, m);
      } else {
        const double e = pow(max(0.0, 1 - pow(t, 3.4)), 0.55);
        Vec3(u * wide * 0.8 * lerp(1, 0.62, t) * e, y0 - 0.012 * len * sin(PI * t) - (1 - u * u) * o.low * 0.4 * e - 0.001, z0 + lerp(-0.12 * len, L * 0.98, t)).toArray(P, m);
      }
      Vec3(0, -s, 0).toArray(N, m);
    }
    addGrid(k.sink("mouth"), n + 1, 5, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &N});
  }
  k.cord("tongue", {{0, y0 - o.low * 0.32, z0}, {0, y0 - o.low * 0.18, z0 + len * 0.3}, {0, y0 - o.low * 0.14, z0 + len * 0.58}}, Girth(o.low * 0.16, wide * 0.36), J);
  // the nostril, a slit in the cere; and the lips, that run back under the eye and make it look the way it does
  const V2 n = top(max(0.16, cere * 0.62)), m = low(max(0.16, cere * 0.62));
  k.sides([&](int s) { k.bead("nostril", {s * W(0.2) * 0.86, lerp(m[1], n[1], 0.56), lerp(m[0], n[0], 0.56) + len * 0.02}, {wide * 0.12, o.high * 0.1, len * 0.05}, H, {.rows = 5, .cols = 7, .turn = {-38, 0, 0}}); });
  const double g = o.gape;
  if (g > 0) k.sides([&](int s) {
    const auto q = [&](double f, double dy, double out) { const Onto p = k.flesh.onto({s * lerp(wide * 1.02, wide * 1.5, f), y0 + dy, z0 - 0.1 * len - g * f}); return Vec3(p.p.clone().addScaledVector(p.n, out)); };
    const auto lip = [&](const Vec3& corner, const V3& a, const V3& b, const V3& c, double r, const Skin& skin) {
      const Vec3 p = q(a[0], a[1], a[2]);
      const Vec3 p2 = q(b[0], b[1], b[2]);
      const Vec3 p3 = q(c[0], c[1], c[2]);
      k.cord("cere", {corner, p, p2, p3}, Girth(r, r), skin, {.cols = 6});
    };
    lip({s * wide * 0.96, y0 + 0.003, z0 + len * 0.16}, {0.05, 0.0025, 0.0015}, {0.5, 0.0, 0.0012}, {1, -0.007, -0.001}, o.low * 0.2, H);
    lip({s * wide * 0.9, y0 - 0.004, z0 + len * 0.16}, {0.05, -0.0035, 0.0012}, {0.5, -0.0055, 0.0004}, {0.9, -0.0105, -0.0015}, o.low * 0.18, J);
  });
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
void tuckLegs(APose& p, double k, double up) {
  dangling(p, "*", k, {TUCK[0] + up, TUCK[1] + up, TUCK[2] + up, TUCK[3] + up}, -2);
  toes(p, {.grip = 26 * k, .shut = 0.5 * k});
}
void airborne(APose& p, const ClipContext& a, double up, const Airborne& o) {
  carried(p, a);
  flight(p, a, 1, {.up = up, .bank = o.bank, .fan = o.fan});
  tuckLegs(p, o.legs, up);
  const double n = birdOf(p.skel).ways.neck;
  reach(p, a, lerp(56, 16, n) + up * 0.9, lerp(0.56, 0.92, n), 1, {.up = orElse(o.look, up * 0.8), .left = o.left, .tilt = -o.bank * 0.8});
}

namespace {

/** A bald one, that hisses where the others scream; and the one that walks. */
bool bald(const ClipContext& a) { return a.options["build"] == "vulture"; }
bool walker(const ClipContext& a) { return a.options["build"] == "runner"; }
/** What stands on its head raised, degrees. */
void bristle(APose& p, double k) { p.turn("Crest", 34 * k); }
/** Hanging from its own wings, a weight in its feet. */
constexpr V4 LOADED{34, -30, 2, 64};
/** Wings shut for the dive: a drop, its wrists for shoulders. */
constexpr Wings DROP{.spread = 0.26, .raise = 17, .sweep = -5, .fold = 0.7, .bend = 0};

/** A scream: four notes, each with the head a little further back, and the last one long. */
void scream(APose& p, double t, const ClipContext& a) {
  const auto note = [&](double b, double l) { return hold(t, b - 0.07, b, b + l, b + l + 0.1); };
  const double n = note(0.42, 0.07) + note(0.7, 0.07) + note(0.96, 0.08), long_ = note(1.3, 0.62), k = hold(t, 0.08, 0.42, 1.95, 2.4), all = n + long_, back = keys(t, {{0.2, 0}, {0.5, 0.35}, {1.0, 0.6}, {1.45, 1}, {1.95, 0.9}, {2.45, 0}});
  p.up += 5 * k + 5 * back;
  p.y -= 0.05 * k;
  neckTo(p, a.L, headAt(p, {.up = 0.12 * k + 0.1 * back, .ahead = 0.2 * k - 0.1 * back + 0.12 * all}), {.up = level(a) + 34 * back + 7 * n - 6 * k, .tilt = 2 * wave(t * 9) * long_});
  p.jaw(30 * n + 38 * long_ + 2.5 * long_ * wave(t * 13));
  wings(p, a, {.spread = 0.13 * k + 0.06 * all, .raise = 13 * k + 9 * all + 8 * back});
  p.tail({.up = -7 * all});
  fan(p, 14 * k);
  bristle(p, k);
  p.breathe(t * 1.3, 1.2 * long_);
  p.blink(max(0.3 * long_, blinks(t, 2.5)));
}
/** What a vulture has for a voice: it leans at you and hisses. */
void hiss(APose& p, double t, const ClipContext& a) {
  const double k = hold(t, 0.1, 0.55, 1.95, 2.4), h = hold(t, 0.5, 0.62, 1.1, 1.25) + 1.15 * hold(t, 1.32, 1.42, 1.9, 2.1);
  p.up -= 9 * k;
  p.y -= 0.12 * k;
  p.z += 0.06 * k;
  neckTo(p, a.L, headAt(p, {.up = -0.3 * k, .ahead = 0.24 * k + 0.12 * h, .left = 0.05 * wave(t * 0.8) * k}).add(Vec3(0, p.y * a.L, 0)), {.up = level(a) - 8 * k + 4 * h, .tilt = 4 * wave(t * 0.8) * k});
  p.jaw(24 * h + 3 * h * wave(t * 12));
  wings(p, a, {.spread = 0.36 * k, .raise = 34 * k + 5 * h, .bend = -8 * k});
  fan(p, 22 * k);
  bristle(p, k);
  p.blink(max(0.12 * k, blinks(t, 2.45)));
}

/** On the ground: standing, eating, quarrelling. */
OwnClips afoot() {
  return {
    {"Idle", clip("Stand", "stand", 9, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // it has time: the weight goes over once and back, the head goes round in a few long looks, each held
      const double side = keys(t, {{0, 0.25}, {2.6, 0.3}, {3.8, -0.55}, {7.2, -0.5}, {8.6, 0.25}, {9, 0.25}});
      const double left = darts(t, {{0, 0}, {1.1, 34}, {2.9, 41}, {3.9, -26}, {5.6, -48}, {7.6, -8}, {8.5, 0}}, 0.17), tilt = darts(t, {{0, 0}, {2.9, 9}, {3.9, 0}, {5.6, -10}, {7.6, 0}}, 0.17), ruffle = hold(t, 6.3, 6.5, 6.8, 7.2);
      over(p, a, side);
      p.breathe(u * 3, 0.9);
      neckTo(p, a.L, headAt(p, {.up = 0.02 * wave(u * 3), .left = left * 0.0012}), {.up = level(a) + darts(t, {{0, 0}, {1.1, 4}, {3.9, -4}, {5.6, 2}, {7.6, 0}}, 0.17), .left = left, .tilt = tilt});
      wings(p, a, {.spread = 0.03 * ruffle, .raise = 7 * ruffle + 3 * ruffle * wave(t * 6)});
      p.tail({.up = 2 * wave(u * 3) - 4 * ruffle, .left = 9 * ring(t - 7, 4.5, 0.6)});
      p.blink(blinks(t, 1.14, 3.95, 5.65, 7.65));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // far round over one shoulder and over the other; then three nods to measure how far that thing down there is
      const double left = darts(t, {{0, 0}, {0.5, 46}, {1.3, 102}, {2.5, 60}, {3.0, -38}, {3.8, -108}, {5.0, -24}, {5.4, 0}}, 0.16), m = hold(t, 5.3, 5.5, 6.5, 6.8), nod = m * wave((t - 5.5) * 1.5);
      over(p, a, -left / 150);
      p.spine({.left = left * 0.09});
      p.breathe(u * 3, 0.7);
      neckTo(p, a.L, headAt(p, {.up = 0.05 + 0.09 * nod, .ahead = 0.12 * m - 0.03, .left = left * 0.0014}), {.up = level(a) - 9 * m, .left = left, .tilt = darts(t, {{0, 0}, {1.3, 10}, {2.5, 0}, {3.8, -10}, {5, 0}}, 0.16)});
      p.tail({.up = 2 * wave(u * 3), .left = -left * 0.05});
      p.blink(blinks(t, 0.55, 1.35, 3.05, 3.85, 5.05));
    })},
    {"Alert", upon("Alert", [](APose& p) { bristle(p, 0.8); })},
    {"Call", clip("Scream", "voice", 2.6, false, [](APose& p, double t, double, const ClipContext& a) { carried(p, a), (bald(a) ? hiss : scream)(p, t, a); }, {.into = "Idle", .marks = {{"call", 0.42}, {"long", 1.3}}})},
    {"Eat", clip("Tear at its prey", "eat", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // a bite, and the whole back pulls against the feet until it gives; twice; the third is swallowed with the head up
      const double G = orElse(a.manner.graze, 62.0), tug = hold(t, 0.62, 1.05, 1.2, 1.32) + hold(t, 2.0, 2.4, 2.62, 2.74), bite = hold(t, 0.3, 0.42, 0.62, 0.8) + hold(t, 1.68, 1.8, 2, 2.18) + hold(t, 2.98, 3.08, 3.14, 3.3);
      const double up = hold(t, 3.2, 3.62, 4.2, 4.72), gulp = hold(t, 3.66, 3.76, 3.8, 3.92) + hold(t, 3.96, 4.06, 4.1, 4.22), give = ring(t - 1.24, 5, 0.3) + ring(t - 2.66, 5, 0.3);
      over(p, a, 0.35 * wave(u));
      p.up += 3 * tug;
      beakTo(p, a.L, 1 - 0.34 * clamp(tug, 0, 1), 0.16 - 0.13 * clamp(bite, 0, 1) + 0.04 * give, G + 8 * bite - 26 * tug, {.ahead = 0.5, .left = 0.05 * wave(t * 4.5) * tug});
      if (up > 0) {
        p.up += 20 * up;
        neckTo(p, a.L, headAt(p, {.up = -0.12, .ahead = 0.1}).add(Vec3(0, p.y * a.L * 0.4, p.z * a.L)), {.up = 22 * up + 8 * gulp}, up);
      }
      p.jaw(20 * hold(t, 0.2, 0.32, 0.36, 0.44) + 20 * hold(t, 1.58, 1.7, 1.74, 1.82) + 22 * hold(t, 2.9, 3, 3.04, 3.12) + 5 * tug + 17 * gulp);
      wings(p, a, {.spread = 0.06 + 0.12 * tug, .raise = 6 + 16 * tug + 3 * give});
      p.tail({.up = 6 - 10 * tug, .left = 4 * wave(u * 2)});
      fan(p, 16 * tug);
      p.leg("*", {.out = 0.03});
      p.blink(blinks(t, 0.36, 1.74, 3.05, 4.5));
    }, {.marks = {{"bite", 0.4}, {"tear", 1.24}, {"tear2", 2.66}, {"swallow", 3.76}}})},
    {"Mantle", clip("Spread its wings over its prey", "eat", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      // a tent of feathers: the fingers on the ground before it, the tail spread behind, and a look for everybody
      const double left = darts(t, {{0, -12}, {0.8, 44}, {2.1, 30}, {2.7, -36}, {4.0, -52}, {4.7, -12}}, 0.13), dare = hold(t, 0.95, 1.1, 1.7, 1.95) + hold(t, 2.9, 3.05, 3.6, 3.85);
      p.y -= 0.2;
      p.up -= 13 - 2 * wave(u * 2);
      p.leg("*", {.out = 0.07});
      p.leg("L", {.ahead = 0.1});
      p.breathe(u * 3, 1.2);
      neckTo(p, a.L, headAt(p, {.up = -0.3, .ahead = 0.24 + 0.08 * dare, .left = left * 0.0035}).add(Vec3(0, p.y * a.L * 0.7, 0)), {.up = level(a) - 8 + 5 * dare, .left = left, .tilt = left * 0.12});
      p.jaw(24 * dare + 2 * dare * wave(t * 11));
      for (int g : {1, -1}) wings(p, a, {.spread = 0.88, .raise = 66 + 3 * wave(u * 3 + 0.2 * g) + 5 * dare - left * 0.05 * g, .sweep = 21, .bend = -34, .pitch = 14}, g > 0 ? 'L' : 'R');
      p.tail({.up = -7 + 2 * wave(u * 3)});
      fan(p, 42);
      bristle(p, 0.7 + 0.3 * dare);
      p.blink(blinks(t, 0.86, 2.76, 4.06));
    })},
    {"SunWings", clip("Spread its wings to the sun", "feel", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
      carried(p, a);
      const double left = darts(t, {{0, 26}, {2.4, 48}, {4.6, -20}, {6.4, 26}}, 0.3), sag = wave(u * 2);
      p.up += 9 + 1.5 * wave(u * 2 + 0.2);
      p.breathe(u * 2, 1.4);
      over(p, a, 0.25 * wave(u));
      neckTo(p, a.L, headAt(p, {.up = 0.03, .ahead = 0.03, .left = left * 0.001}), {.up = level(a) + 9, .left = left});
      for (int g : {1, -1}) wings(p, a, {.spread = 1, .raise = 80 + 2.5 * sag + g * 2 * wave(u), .sweep = 3, .bend = -7 + 2 * wave(u * 2 + 0.3), .pitch = -30}, g > 0 ? 'L' : 'R');
      p.tail({.up = 3 * wave(u * 2 + 0.4)});
      fan(p, 26);
      p.blink(0.42 + 0.58 * hold(t, 2.9, 3.3, 3.9, 4.4));
    })},
    {"Threaten", upon("Threaten", [](APose& p) { bristle(p, 1); })},
    {"Attack", upon("Attack", [](APose& p, double t) { bristle(p, hold(t, 0.1, 0.3, 1, 1.25)); })},
    {"Scared", upon("Scared", [](APose& p) { bristle(p, -0.5); })},
    {"Stamp", clip("Stamp on a snake", "fight", 1.9, false, [](APose& p, double t, double, const ClipContext& a) {
      carried(p, a);
      // up with the knee, and down harder than it can fall; again; and a hop back out of reach of its teeth
      double lift = 0, jolt = 0;
      for (double h : {0.42, 0.86}) {
        lift += keys(t, {{h - 0.3, 0}, {h - 0.09, 1}, {h, 0}}) * (t < h ? 1 : 0);
        jolt += hold(t, h - 0.02, h + 0.02, h + 0.05, h + 0.2);
      }
      const double k = hold(t, 0.05, 0.25, 1.3, 1.7), v = clamp((t - 1.12) / 0.34, 0, 1), hop = 4 * v * (1 - v) * 0.36, back = ramp(t, 1.12, 1.46) * (1 - ramp(t, 1.62, 1.9)), high = walker(a) ? 0.62 : 0.5;
      over(p, a, -0.8 * hold(t, 0, 0.14, 0.92, 1.1));
      p.up += 9 * lift - 8 * jolt;
      p.y += -0.07 * k - 0.06 * jolt + hop;
      p.z -= 0.22 * back;
      p.leg("L", {.up = high * lift + hop, .ahead = 0.26 * lift + 0.2 * hold(t, 0.3, 0.42, 0.95, 1.1) - 0.22 * back, .flat = 1 - clamp(lift * 2, 0, 1), .curl = 30 * lift});
      p.leg("R", {.up = hop, .ahead = -0.22 * back});
      toes(p, {.grip = 40 * lift - 14 * jolt}, 'L');
      neckTo(p, a.L, headAt(p, {.up = 0.1 * lift - 0.12 * jolt, .ahead = 0.16 * k - 0.1 * lift}).add(Vec3(0, p.y * a.L * 0.7, p.z * a.L * 0.9)), {.up = level(a) - 30 * k + 6 * jolt});
      Wings f = beat(t * 2.6, {.up = 26, .down = 16, .fold = 0.4}, 1, 62);
      f.raise *= k, f.spread = 0.52 * k, f.bend *= k;
      wings(p, a, f);
      fan(p, 26 * k);
      p.tail({.up = 8 * k});
      bristle(p, k);
      p.jaw(14 * hold(t, 0.9, 1, 1.2, 1.35));
      p.blink(blinks(t, 0.42, 0.86, 1.75));
    }, {.into = "Idle", .marks = {{"stamp", 0.42}, {"stamp2", 0.86}}})},
  };
}
/** Off the ground: what it does with its wings, in the air, on a branch and in the water. */
OwnClips aloft() {
  return {
    {"TakeOff", upon("TakeOff", [](APose& p, double t) {
      const double l = 0.24 * hold(t, 0.42, 0.66, 0.76, 1.15);
      p.y += l;
      p.leg("*", {.up = p.legs["L"].up + l + 0.1 * hold(t, 0.44, 0.6, 0.66, 0.9)});
      tuckLegs(p, ramp(t, 0.55, 1.1));
    }, {.length = 1.15})},
    // (long talons: they close round the branch without going into it)
    {"Perch", upon("Perch", [](APose& p) { toes(p, {.grip = -9}); })},
    {"EatStart", BIRD()["EatStart"].with({.length = 0.8, .fn = [](APose& p, double t, double u, const ClipContext& a) { BIRD()["EatStart"].fn(p, t * 0.75, u, a); }})},
    {"Die", upon("Die", [](APose& p, double t, double, const ClipContext& a) { p.sink -= 0.09 * ramp(t, 0.4, 0.9), wings(p, a, {.spread = -0.18 * ramp(t, 0.8, 1.3), .raise = -11 * ramp(t, 0.8, 1.3)}, 'L'); })},
    {"Dead", upon("Dead", [](APose& p, double, double, const ClipContext& a) { p.sink -= 0.09, wings(p, a, {.spread = -0.18, .raise = -11}, 'L'); })},
    {"Fly", upon("Fly", [](APose& p) { tuckLegs(p, 1); }, {.length = 0.6})},
    {"Glide", upon("Glide", [](APose& p) { tuckLegs(p, 1); })},
    // (talons as long as these need room before they touch)
    {"Land", upon("Land", [](APose& p, double t) { p.y += 0.45 * hold(t, 0, 0.12, 0.38, 0.66); })},
    {"Soar", upon("Soar", [](APose& p) { tuckLegs(p, 1); })},
    {"Hover", clip("Hang on the wind", "air", 0.62, true, [](APose& p, double, double u, const ClipContext& a) {
      // the body works, the head is nailed to the sky
      p.y += 0.24 + 0.05 * sin(TAU * (u - 0.3));
      airborne(p, a, 34 + 2 * sin(TAU * (u - 0.1)), {.fan = 46});
      dangling(p, "*", 1, {62, -40, -24, 30}, 0);
      Wings f = beat(u, {.up = 34, .down = 30, .fold = 0.35}, 1, 92);
      f.spread = 0.94, f.sweep += 10, f.pitch -= 16;
      wings(p, a, f);
      neckTo(p, a.L, headAt(p, {.up = 0.02, .ahead = 0.24}), {.up = -42});
      p.tail({.up = -16 + 4 * wave(u)});
    }, {.speed = 0})},
    {"Stoop", clip("Tip over into a dive", "air", 1.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // over one wing, the wings shut on the way, and down
      const double k = ramp(t, 0.12, 0.95), roll = hold(t, 0.05, 0.42, 0.55, 1.05);
      airborne(p, a, lerp(-2, -66, k), {.bank = 52 * roll, .fan = lerp(birdOf(p.skel).ways.fan, -4, k), .left = 14 * roll});
      const Wings w = between(OPEN, DROP, ramp(t, 0.3, 1.05));
      Wings right = w, left = w;
      right.raise += 14 * roll, left.raise -= 10 * roll;
      wings(p, a, right, 'R');
      wings(p, a, left, 'L');
    }, {.speed = 16, .into = "Dive"})},
    {"Dive", clip("Dive", "air", 1.1, true, [](APose& p, double t, double u, const ClipContext& a) {
      airborne(p, a, -66 + 1.2 * wave(u), {.bank = 5 * wave(u + 0.2), .fan = -4});
      const double n = 0.7 * wave(t * 14.55);
      for (int g : {1, -1}) {
        Wings w = DROP;
        w.raise = DROP.raise + n * g + 2.4 * wave(u + 0.25 * g), w.spread = DROP.spread + 0.02 * wave(u * 2 + 0.25 * g);
        wings(p, a, w, g > 0 ? 'L' : 'R');
      }
      p.tail({.up = 0.8 * n, .left = 5 * wave(u + 0.45)});
      p.blink(0.2);
    }, {.speed = 42})},
    {"PullOut", clip("Pull out of a dive", "air", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
      // the wings open against all that speed and bend with it; past level, and back to it
      const double up = keys(t, {{0, -66}, {0.2, -62}, {0.75, 22}, {1.1, 9}, {1.5, -2}}), load = hold(t, 0.15, 0.42, 0.62, 1.2), open = ramp(t, 0.05, 0.42);
      p.y -= 0.3 * hold(t, 0.1, 0.45, 0.55, 1.1);
      airborne(p, a, up, {.fan = lerp(-4, birdOf(p.skel).ways.fan, open) + 22 * load, .look = min(up * 0.5, 0.0)});
      const Wings w = between(DROP, OPEN, open);
      wings(p, a, {.spread = w.spread, .raise = w.raise + 16 * load + 4 * ring(t - 0.9, 2.6, 0.5), .sweep = w.sweep + 9 * load, .fold = w.fold, .bend = w.bend + 24 * load, .pitch = w.pitch - 14 * load});
      p.blink(blinks(t, 1.1));
    }, {.speed = 24, .into = "Glide"})},
    {"Strike", clip("Strike, talons first", "air", 1.7, false, [](APose& p, double t, double, const ClipContext& a) {
      // it stands back on its wings and all of it is behind its feet; what they shut on is carried off
      const double swing = hold(t, 0.16, 0.56, 0.72, 1.15), hit = hold(t, 0.62, 0.68, 0.72, 0.98), shut = hold(t, 0.6, 0.68, 1.1, 1.5), up = keys(t, {{0, -4}, {0.3, -12}, {0.58, 34}, {0.7, 30}, {1.0, 8}, {1.7, 2}});
      p.y += 0.14 * swing - 0.1 * hit;
      p.z += -0.06 * hit;
      airborne(p, a, up, {.fan = 30 + 26 * swing, .legs = 1 - swing, .look = lerp(-4, -18, swing)});
      const double k = clamp(swing * 1.15, 0, 1);
      dangling(p, "*", 1, {lerp(TUCK[0], 82, k), lerp(TUCK[1], 48, k), lerp(TUCK[2], 72, k), lerp(TUCK[3], 128 - 30 * shut, k)}, 7 * k);
      toes(p, {.grip = 26 * (1 - k) - 22 * k * (1 - shut) + 58 * shut * k});
      constexpr Wings back{.spread = 0.96, .raise = 132, .sweep = 26, .bend = 16, .pitch = -20};
      const Wings w = between(OPEN, back, hold(t, 0.12, 0.5, 0.66, 0.76)), f = spread(beat((t - 0.72) / 0.49, {.up = 58, .down = 42, .fold = 0.6}));
      wings(p, a, between(w, f, ramp(t, 0.66, 0.78)));
      p.jaw(24 * hold(t, 0.36, 0.5, 0.74, 0.95));
      bristle(p, swing);
    }, {.speed = 13, .into = "Fly", .marks = {{"hit", 0.64}}})},
    {"Snatch", clip("Snatch a fish from the water", "water", 2.7, false, [](APose& p, double t, double, const ClipContext& a) {
      // the feet let down ahead, into the water and dragged back by it; then up, with what is in them
      const double low = hold(t, 0.1, 0.75, 1.02, 1.8), swing = ramp(t, 0.25, 0.8), drag = ramp(t, 0.98, 1.34), hang = ramp(t, 1.36, 1.9), wet = hold(t, 0.94, 1.02, 1.2, 1.4), up = keys(t, {{0, 0}, {0.6, 12}, {0.98, 20}, {1.25, -8}, {1.7, 16}, {2.7, 8}});
      p.y += 0.36 * ramp(t, 0.05, 0.6) - 0.3 * low - 0.08 * wet;
      airborne(p, a, up, {.fan = 32 + 18 * hold(t, 0.3, 0.7, 1.7, 2.3), .legs = 1 - swing, .look = lerp(-6, -44, hold(t, 0.1, 0.5, 1.2, 1.6))});
      constexpr V4 ahead{58, 24, 48, 118}, dragged{6, -30, -52, 8};
      const auto go = [&](int i) { return lerp(lerp(lerp(TUCK[i], ahead[i], swing), dragged[i], drag), LOADED[i], hang); };
      dangling(p, "*", 1, {go(0), go(1), go(2), go(3)}, 4 * swing);
      toes(p, {.grip = lerp(26, -20, swing) + 80 * ramp(t, 1.0, 1.14)});
      constexpr Wings back{.spread = 0.98, .raise = 122, .sweep = 14, .bend = 14, .pitch = -12};
      const Wings w = between(OPEN, back, hold(t, 0.35, 0.85, 1.0, 1.1)), f = spread(beat((t - 1.02) / 0.56, {.up = 62, .down = 46, .fold = 0.6}));
      wings(p, a, between(w, f, ramp(t, 0.98, 1.12)));
      p.roll += 5 * ring(t - 1.1, 3, 0.4);
    }, {.speed = 10, .into = "Carry", .marks = {{"dip", 1.0}, {"grip", 1.12}}})},
    {"Carry", clip("Fly with prey in its feet", "air", 0.56, true, [](APose& p, double, double u, const ClipContext& a) {
      p.y += 0.36 + 0.15 * sin(TAU * (u - 0.3));
      airborne(p, a, 8 + 3.5 * sin(TAU * (u - 0.1)), {.fan = 32, .legs = 0, .look = -4});
      const double s = 5 * sin(TAU * (u - 0.42));
      dangling(p, "*", 1, {LOADED[0], LOADED[1] + s, LOADED[2] + 1.5 * s, LOADED[3] + s}, 4);
      toes(p, {.grip = 60});
      wings(p, a, spread(beat(u, {.up = 62, .down = 46, .fold = 0.6})));
    }, {.speed = 8})},
    {"Swim", clip("Row itself ashore", "water", 1.7, true, [](APose& p, double, double u, const ClipContext& a) {
      carried(p, a);
      p.through = true;
      p.draft = waterline(p.skel, a.L, 0.9);
      // no duck: it lies on the water and rows with its wings, both at once
      Wings f = beat(u, {.up = 26, .down = 30, .fold = 0.5}, 1, 82);
      const double pull = sin(TAU * (u - 0.08));
      p.up -= birdOf(p.skel).slope * 0.62 - 4 - 4 * pull;
      p.y += 0.05 * sin(TAU * (u - 0.3));
      p.z += 0.05 * pull;
      f.spread = 0.9, f.bend *= 0.6;
      f.sweep = u < 0.56 ? lerp(30, -26, smoothstep(0, 0.56, u)) : lerp(-26, 30, smoothstep(0.56, 1, u));
      wings(p, a, f);
      for (const char* id : {"L", "R"}) { const double v = wave(u + (*id == 'L' ? 0 : 0.5)); dangling(p, id, 1, {24 + 16 * v, -52 + 20 * v, -30 + 24 * v, 10 + 30 * v}, 4); }
      neckTo(p, a.L, headAt(p, {.up = 0.05, .ahead = 0.14 + 0.05 * pull}), {.up = level(a) + 6});
      fan(p, 14);
      p.blink(0.15);
    }, {.speed = 1.4})},
  };
}
OwnClips clips() { return alive(afoot().take(aloft())); }

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
using Cs = Rec<RGB>;
/** A place in the trunk's own frame: up from its axis, along it. */
V2 lying(const Traits& t, double y, double z) {
  const BirdJoints& j = faceOf(t);
  const double a = atan2(j.chest[0] - j.hips[0], j.chest[1] - j.hips[1]), C = cos(a), S = sin(a), dy = y - j.body[0], dz = z - j.body[1];
  return {dy * C - dz * S, dz * C + dy * S};
}

/** The head: the crown, the face, a stripe through the eye or a moustache under it. */
void face(Spot& p, const Cs& c, const Traits& t) {
  const BirdJoints& j = faceOf(t);
  const double hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs, ey = (j.eye[1] - j.head[0]) / hs, ez = (j.eye[2] - j.head[1]) / hs;
  const bool bare = t.options["head"] == "bare";
  const Str& mask = t.options["mask"];
  p.set(bare ? c["skin"] : c["head"]);
  if (bare) {
    // skin: warmer in its folds, a little down on it
    p.tone(0.86 + 0.24 * noise(p.x, p.y, p.z, 0.022, 3));
    if (strokes(p, 0.03, 0.007, 0.3, 4) > 0.4) p.mix(c["light"], 0.5);
    return;
  }
  const double back = ez - z;
  if (mask == "stripe") p.mix(c["mask"], edge(0.0125 + 0.012 * smoothstep(0, 0.09, back) + 0.006 * noise(p.x, p.y, p.z, 0.02, 2) - abs(y - ey + 0.012 * smoothstep(0.02, 0.14, back)), 0, 0.004) * (back > -0.045 ? 1 : 0));
  if (mask == "moustache") p.mix(c["mask"], max(edge(y, ey + 0.012 - 0.22 * max(0.0, back), 0.006), edge(0.0165 * (0.75 + (ey - y) * 4) - abs(back + 0.006 - (ey - y) * 0.1), 0, 0.004) * edge(y, ey - 0.088, 0.012) * (1 - edge(y, ey + 0.012, 0.004)), edge(back, 0.066, 0.01)));
  if (mask == "brow") p.mix(c["mask"], edge(back, -0.03, 0.01) * edge(0.022 - abs(y - ey + 0.005), 0, 0.005)).mix(c["light"], edge(0.0085 - abs(y - ey - 0.026 + 0.12 * back * back), 0, 0.004) * edge(back, -0.04, 0.01));
  if (mask == "face") p.mix(c["skin"], edge(0.046 - hypot((back + 0.005) * 0.75, y - ey + 0.006), 0, 0.004));
  if (p.on.empty() && strokes(p, 0.034, 0.0085, 0.42, 2) > 0.35) p.tone(p.c[0] + p.c[1] + p.c[2] > 1.6 ? 0.84 : 0.72);
}
/** The neck: the nape's colour behind, the throat's before. */
Spot& collarOf(Spot& p, const Cs& c) { return p.set(c["nape"]).mix(c["throat"], edge(p.nz - 0.6 * p.ny, 0.42, 0.25)); }
/** One feather's colours. */
void plume(Spot& p, const Barb& b, const Cs& c, const Traits& t) {
  static constexpr std::string_view SMALL[] = {"body", "covert", "lesser", "fluff", "crest", "under", "uppertail", "undertail", "ruff", "head"};
  const Str &pat = t.pattern, &bands = t.options["bands"], &patch = t.options["patch"], &kind = b.kind;
  const bool small = includes(SMALL, kind), quill = kind == "primary" || kind == "secondary" || kind == "tertial", tail = kind == "tail" || kind == "streamer", shaft = abs(b.u) < 0.05, fluff = kind == "fluff";
  const double rim = small ? max(edge(abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : max(edge(abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05));
  const auto [up, along] = lying(t, p.y, p.z);
  const bool front = kind == "body" && up < -0.012 && (p.nz > 0.1 || up < -0.05);
  p.set(front || fluff ? c["breast"] : c["coat"]);
  if (kind == "hackle") collarOf(p, c);
  if (kind == "head") face(p, c, t), p.mix(c["nape"], (t.options["mask"] == "stripe" ? 0.3 : 1) * smoothstep(0.02, 0.09, (faceOf(t).eye[2] - p.z) / headOf(t)));
  if (kind == "crest") p.set(c["crest"]);
  if (kind == "ruff") p.set(c["ruff"]);
  if (fluff) p.set(c["legging"]);
  if (tail || kind == "uppertail" || kind == "undertail") p.set(c["tail"]);
  if (quill) {
    p.set(c["wing"]);
    if (kind == "tertial") p.mix(c["coat"], 0.6);
    if (kind == "secondary") p.mix(c["coat"], 0.22);
    // paler where nobody sees it but from below: at the root of the inner vane
    if (kind == "primary") p.mix(c["window"], 0.85 * (1 - edge(b.v, 0.5 + 0.1 * sin(b.i * 40), 0.05)) * edge(b.i, 0.52, 0.02));
    if (patch == "secondaries" && kind == "secondary") p.mix(c["light"], edge(b.v, 0.3, 0.03) * (1 - edge(b.v, 0.93, 0.03)));
  }
  if (kind == "under") p.set(c["lining"]);
  if (kind == "covert") p.mix(c["wing"], 0.24 * edge(b.v, 0.5, 0.1));
  if (patch == "shoulder" && (kind == "covert" || kind == "lesser")) p.mix(c["light"], 0.85);
  // bars
  if (bands != "none" && (tail || quill)) {
    const bool broad = bands == "broad";
    const double f = b.v * (broad ? 3.4 : 7) + 0.18 * abs(b.u), d = abs(f - floor(f) - 0.5) * 2;
    if (tail || bands == "fine" || b.v < 0.8) p.mix(c["bar"], (tail ? 0.92 : 0.5) * (1 - edge(d, broad ? 0.52 : 0.4, 0.1)) * (b.v < 0.9 ? 1 : 0));
  }
  if (kind == "streamer") p.mix(c["tailTip"], edge(b.v, 0.8, 0.02) * (1 - edge(b.v, 0.93, 0.02))).mix(c["light"], edge(b.v, 0.94, 0.02));
  else if (tail) p.mix(c["tailTip"], edge(b.v, t.options["tail"] == "streamers" ? 0.8 : 0.93, 0.02));
  // the body's own pattern
  if (front || fluff) {
    if (pat == "barred") p.mix(c["dark"], 0.85 * (b.v > 0.6 && b.v < 0.83 ? 1 : b.v > 0.1 && b.v < 0.36 ? 0.8 : 0));
    if (pat == "banded") p.mix(fluff || along < 0.1 ? c["dark"] : c["ruff"], fluff ? (b.v > 0.55 && b.v < 0.83 ? 0.8 : 0) : along > 0.09 ? 1 : 0);
    if (pat == "necklace" && along > 0.12) p.mix(c["dark"], 0.7 * (abs(b.u) < 0.3 && b.v > 0.4 && b.v < 0.86 ? 1 : 0));
  }
  if (pat == "streaked" && (kind == "body" || fluff || kind == "hackle" || kind == "head")) p.mix(c["dark"], 0.72 * edge(b.v, 0.25, 0.1) * (1 - edge(abs(b.u), 0.32, 0.2)));
  // a lighter rim on what lies on the back, a darker line on a light one
  const bool pale = p.c[0] + p.c[1] + p.c[2] > 1.75;
  if (pat == "edged" && !front && small && kind != "under") p.mix(c["edge"], 0.75 * rim);
  else if (kind == "hackle") p.mix(c["edge"], (pale ? 0.2 : 0.55) * edge(abs(b.u), 0.5, 0.3)).tone(1 - 0.24 * edge(b.v, 0.8, 0.1));
  else p.tone(1 - (pale ? 0.17 : 0.26) * rim);
  if (shaft && kind != "hackle") p.tone(tail || quill ? (pale ? 0.8 : 1.3) : 0.9);
}

/** What stands on its head: a harpy's horns, an osprey's rough nape, a secretary's quills, a condor's comb. */
void topknot(Kit& k, const Kit::Local& h, double hs) {
  const Str kind = k.opt("crest");
  if (kind == "none") return;
  const Skin on = k.on("Crest");
  if (kind == "horns") k.sides([&](int s) {
    for (int i = 0; i < 6; i++) {
      const double f = i / 5.0, l = lerp(0.13, 0.105, abs(f - 0.35)) * hs;
      const Vec3 a = v3(h(s * lerp(0.034, 0.052, f), lerp(0.066, 0.05, f), lerp(0.016, -0.03, f))), d = Vec3(s * lerp(0.28, 0.62, f), lerp(0.8, 0.42, f), lerp(-0.85, -1, f)).normalize();
      feather(k, "crest", {.line = {a, a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l).add(Vec3(0, -0.012 * hs, -0.012 * hs))}, .out = {s * 0.7, 0.3, 0.7}, .wide = 0.0195 * hs, .tip = 0.45, .cup = 0.3, .fine = 1, .skin = on, .i = f});
    }
  });
  if (kind == "nape") for (int i = 0; i < 16; i++) {
    const double f = i / 15.0, x = ((i * 7) % 16) / 15.0 - 0.5, l = lerp(0.075, 0.06, f) * hs;
    const Vec3 a = v3(h(x * 0.075, lerp(0.066, 0.02, f), lerp(-0.018, -0.048, f))), d = Vec3(x * 1.1, lerp(0.42, -0.1, f), -1).normalize();
    feather(k, "crest", {.line = {a, a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l).add(Vec3(0, -0.01 * hs, 0))}, .out = {x, 1, 0.3}, .wide = 0.0115 * hs, .tip = 0.8, .cup = 0.3, .fine = 4, .skin = on, .i = f, .flat = 0.5});
  }
  if (kind == "plumes") k.sides([&](int s) {
    // black quills with a blade at the end, hung on the nape in a fan
    for (int i = 0; i < 5; i++) {
      const double f = i / 4.0, l = lerp(0.21, 0.16, f) * hs;
      const Vec3 a = v3(h(s * lerp(0.012, 0.04, f), lerp(0.056, 0.012, f), lerp(-0.034, -0.04, f))), d = Vec3(s * lerp(0.06, 0.42, f), lerp(0.62, -0.5, f), -1).normalize();
      Pts line;
      for (double v : {0.0, 0.35, 0.7, 1.0}) line.push_back(a.clone().addScaledVector(d, l * v).add(Vec3(0, -0.24 * l * v * v, 0)));
      feather(k, "crest", {.line = line, .out = {s * 0.9, 0.35, 0.1}, .wide = 0.0175 * hs, .tip = 0.2, .cup = 0.25, .stalk = 0.2, .fine = 1, .skin = on, .i = f});
    }
  });
  if (kind == "comb") {
    const double g = min(1.3, 0.7 + 0.3 * k.b("brow"));
    const auto hit = k.flesh.hit(h(0, 0.02, 0.1), {0, 1, 0});
    const Vec3 top = hit ? *hit : v3(h(0, 0.06, 0.1));
    const Skin head = k.on("Head");
    k.bead("comb", top.clone().add(Vec3(0, 0.012 * hs * g, 0.0)), {0.0115 * hs, 0.031 * hs * g, 0.066 * hs}, head, {.rows = 16, .cols = 18, .warp = [](Vec3& p) { p.y += 0.12 * sin(p.z * 7) * (p.y > 0 ? 1 : 0), p.x *= 1 + 0.16 * sin(p.z * 15 + p.y * 5); }, .turn = {6, 0, 0}});
    k.sides([&](int s) { k.bead("comb", h(s * 0.034, -0.03, 0.075), {0.007 * hs, 0.018 * hs, 0.028 * hs}, head, {.rows = 8, .cols = 10, .turn = {-14, 0, 6.0 * s}}); });
  }
}
/** A collar of down where a bare neck comes out of the coat. */
void collar(Kit& k) {
  const List<Str>& n = k.skel.roles.neck;
  const Vec3 a = v3(k.j(n[0])), b = v3(k.j(n[1])), z = Vec3(0, 0.62, 0.78).normalize();
  const double fl = 0.6 + 0.4 * k.b("fluff");
  constexpr int rows = 5;
  for (int row = 0; row < rows; row++) {
    const int num = 15 + 3 * row;
    const auto ring = k.ring(a.clone().lerp(b, 1.3 - 0.17 * row), z, num, 0, true);
    const double f = double(row) / (rows - 1);
    for (int i = 0; i < int(ring.size()); i++) {
      const RingPoint& q = ring[i];
      const double e = mod(i * 0.618, 1) - 0.5, l = lerp(0.062, 0.1, f) * fl * (0.86 + 0.28 * mod(i * 0.37, 1));
      const Vec3 p = q.p.clone().addScaledVector(q.n, -0.006), d = q.n.clone().addScaledVector(z, lerp(0.75, -0.75, f) + 0.25 * e).addScaledVector(Vec3().crossVectors(z, q.n), e * 0.35).normalize();
      feather(k, "ruff", {
        .line = {p, p.clone().addScaledVector(d, l * 0.5).addScaledVector(q.n, 0.008), p.clone().addScaledVector(d, l * 0.86).addScaledVector(z, -l * 0.4).addScaledVector(q.n, 0.012)},
        .out = q.n.clone().addScaledVector(z, lerp(0.9, 0.2, f)).normalize(), .wide = lerp(0.019, 0.025, f), .tip = 0.12, .cup = 0.4, .fine = 0, .skin = k.skinAt(p), .i = double(i) / num, .flat = 0.45,
      });
    }
  }
}
/** Two feathers in the middle of the tail that are twice as long as the rest. */
void streamers(Kit& k, double tl) {
  // (only the runner's tail has a second bone; the others hold theirs so low that what is twice as long has to trail off behind them, or it would be in the ground)
  const List<YZ>& tail = birdOf(k.skel).joints.tail;
  const List<Str> bones = filled(int(tail.size()) - 1, [](int i) { return "Tail" + std::to_string(i + 1); });
  const bool two = bones.size() > 1;
  const Vec3 a = v3(k.j("Tail1")), e(0, tail.back()[0], tail.back()[1]), b = two ? v3(k.j("Tail2")) : a.clone().lerp(e, 0.8);
  const auto skin = k.chain(bones);
  const Vec3 end = two ? b.clone().lerp(e, 1.25) : e.clone().sub(a).normalize().multiplyScalar(0.3).add(Vec3(0, 0, -0.7)).normalize().multiplyScalar(1.1 * e.distanceTo(a)).add(b);
  k.sides([&](int s) {
    feather(k, "streamer", {
      .line = {a.clone().add(Vec3(s * 0.006, 0.004, 0)), b.clone().add(Vec3(s * 0.016, 0.004, 0)), end.clone().add(Vec3(s * 0.034, 0.02 * tl, 0))},
      .out = {s * 0.25, 1, 0.3}, .wide = 0.027, .tip = 0.35, .cup = 0.2, .fine = 3, .skin = [&](double v) { return skin(a.clone().lerp(end, v)); }, .i = 0,
    });
  });
}

}  // namespace

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
InTrunk inTrunk(const Kit& k) {
  const BirdInfo& b = birdOf(k.skel);
  return {b.joints.body[0], b.joints.body[1], cos((b.slope * PI) / 180), sin((b.slope * PI) / 180)};
}

namespace {
constexpr int SHELL_ROWS = 21, SHELL_COLS = 40;
}
Vec3 Shell::dir(double a, double t) const { return up.clone().multiplyScalar(cos(t * DEG)).addScaledVector(fw, sin(t * DEG) * cos(a * DEG)).addScaledVector(X, sin(t * DEG) * sin(a * DEG)); }
double Shell::far(double a, double t) const {
  const double x = mod(mod(a, 360) + 360, 360) / (360.0 / SHELL_COLS), y = clamp(t / 7.5, 0, SHELL_ROWS - 1.001);
  const int i = int(floor(y)), j = int(floor(x)) % SHELL_COLS;
  const auto g = [&](int m) { return lerp(R[m][j], R[m][(j + 1) % SHELL_COLS], x - floor(x)); };
  return lerp(g(i), g(i + 1), y - i);
}
Vec3 Shell::at(double a, double t, double lift) const { return c.clone().addScaledVector(dir(a, t), far(a, t) + o.off + lift); }
RingPoint Shell::on(double a, double t, double lift) const {
  const Vec3 d = dir(a, t);
  Vec3 e = t < 8 ? up : Vec3().crossVectors(at(a, t + 3, 0).sub(at(a, t - 3, 0)), at(a + 4, t, 0).sub(at(a - 4, t, 0))).normalize();
  if (e.dot(d) < 0) e.negate();
  return {at(a, t, o.thick + lift), e};
}
Shell shell(Kit& k, std::string_view channel, const ShellOptions& o) {
  constexpr int nt = SHELL_ROWS, na = SHELL_COLS;
  Shell s;
  s.o = o;
  s.c = v3(o.at);
  s.up = Vec3(0, cos(o.tilt * DEG), -sin(o.tilt * DEG));
  s.fw = Vec3(0, -s.up.z, s.up.y);
  const Vec3 &c = s.c, &up = s.up, &fw = s.fw;
  const Skin H = k.on("Head");
  List<Doubles>& R = s.R;
  R = filled(nt, [&](int i) {
    return filled(na, [&](int j) {
      const Vec3 d = s.dir(j * (360.0 / na), i * 7.5);
      const auto hit = k.flesh.hit(c, d, o.far + 0.05);
      double r = min(hit ? hit->distanceTo(c) : o.far, o.far);
      for (const Room& q : o.room) {
        const Vec3 m = q.at.clone().sub(c);
        const double b = m.dot(d), e = b * b - m.lengthSq() + q.r * q.r;
        if (e > 0 && b > 0) r = max(r, b + sqrt(e));
      }
      return r;
    });
  });
  double top = 0;
  for (double r : R[0]) top += r;
  R[0].assign(na, top / na);
  for (int n = 0; n < o.stiff; n++) {
    const List<Doubles> was = R;
    for (int i = 0; i < nt; i++) for (int j = 0; j < na; j++) {
      const Doubles& row = was[i];
      R[i][j] = max(row[j], (row[(j + 1) % na] + row[(j + na - 1) % na] + was[max(i - 1, 0)][j] + was[min(i + 1, nt - 1)][j]) / 4);
    }
  }
  const int rows = o.rows, nc = k.n(o.cols);
  Floats P((rows + 3) * nc * 3), N(P.size());
  for (int i = 0; i < rows + 3; i++) for (int j = 0; j < nc; j++) {
    // over its edge and a little way in under it
    const double a = (double(j) / nc) * 360, t = s.low(a) * min(1.0, double(i) / rows) - (i == rows + 2 ? 5 : 0);
    RingPoint q = s.on(a, t);
    if (i > rows) q = {s.at(a, t, 0), q.n.negate()};
    q.p.toArray(P, (i * nc + j) * 3);
    q.n.toArray(N, (i * nc + j) * 3);
  }
  addGrid(k.sink(channel), rows + 3, nc, P, [&](int, int) -> const Skin& { return H; }, {.closed = true, .hint = &N});
  const auto under = [&](const Vec3& p, std::string_view = "") {
    const Vec3 d = p.clone().sub(c);
    const double l = d.length(), t = acos(clamp(d.dot(up) / l, -1, 1)) / DEG, a = atan2(d.x, d.dot(fw)) / DEG;
    return l > o.far * 1.5 ? -1.0 : s.low(a) - t - 2;
  };
  press(k, under, {"head", "hackle", "crest", "body", "disc", "tuft"});
  // (a comb is not feathers: what stands out through it is let in)
  if (Sink* comb = k.fur ? Kit::drawnIn(*k.fur, "comb") : nullptr) for (int i = 0; i < comb->count(); i++) {
    const Vec3 p(comb->pos[i * 3], comb->pos[i * 3 + 1], comb->pos[i * 3 + 2]);
    if (!(under(p) > 0)) continue;
    const auto q = k.flesh.hit(c, p.clone().sub(c), 0.4);
    if (q && q->distanceTo(c) < p.distanceTo(c)) q->toArray(comb->pos, i * 3);
  }
  return s;
}
void rimmed(Kit& k, std::string_view channel, const Shell& s, double r, int n) {
  loop(k, channel, filled(n, [&](int i) { const double a = (double(i) / n) * 360; return s.on(a, s.low(a) - 0.6, -r * 0.35).p; }), r, k.on("Head"));
}

int foremost(const List<RingPoint>& ring) {
  int b = 0;
  for (size_t i = 0; i < ring.size(); i++) if (ring[i].p.z > ring[b].p.z) b = int(i);
  return b;
}

void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r;
  const auto& S = k.skinAt;
  const TrunkFrame T = trunk(k);
  const Vec3 z = a.ahead.clone().normalize(), root = a.at.clone().addScaledVector(z, -r * 0.12);
  const auto one = k.strap("yarn", root, z, {.wide = r * 0.62, .thick = r * 0.2, .off = r * 0.02, .round = true, .skin = S});
  k.strap("yarn", root.clone().addScaledVector(z, r * 0.2), z.clone().add(Vec3(0.16, 0.1, 0)).normalize(), {.wide = r * 0.46, .thick = r * 0.2, .off = r * 0.17, .round = true, .skin = S});
  const int many = int(one.size());
  const RingPoint& f = one[(foremost(one) + int(round(many * 0.94))) % many];
  const double w = max(r * 0.27, k.need("girth").r * 0.17);
  const auto end = [&](const Pts& pts, const Vec3& up) {
    const Curve c = curve(pts);
    k.cord("yarn", pts, Girth(r * 0.06, w), S, {.cols = 10, .up = up});
    for (const auto& [from, to] : {V2{0.62, 0.7}, V2{0.78, 0.86}}) k.cord("stripe", {c(from), c((from + to) / 2), c(to)}, Girth(r * 0.072, w * 1.035), S, {.cols = 10, .up = up});
    const Vec3 e = pts.back(), d = e.clone().sub(c(0.9)).normalize(), side = Vec3().crossVectors(up, d).normalize();
    const Skin skin = S(e);
    for (int i = 0; i < 7; i++) k.lock(e.clone().addScaledVector(side, (i / 3.0 - 1) * w * 0.85).addScaledVector(d, -r * 0.03), d.clone().addScaledVector(side, (i % 3 - 1) * 0.12), {.len = r * 0.3, .wide = r * 0.05, .thick = 0.8, .droop = 0.05, .skin = skin, .sink = "stripe"});
  };
  // down the breast: from the knot to where the belly turns under
  const Vec3 start = f.p.clone().addScaledVector(f.n, r * 0.1);
  const auto lie = [&](const Vec3& p, double off) { const Onto q = k.flesh.onto(p, true); return Vec3(q.p.clone().addScaledVector(q.n, off)); };
  k.bead("yarn", start, {r * 0.27, r * 0.24, r * 0.2}, S(f.p), {.rows = 9, .cols = 12, .warp = [](Vec3& p) { p.x *= 1 + 0.12 * sin(p.y * 7); }, .turn = facing(f.n)});
  const Vec3 low = v3(T(0.035, -0.12, 0.13)), n0 = k.flesh.onto(low, true).n;
  const Vec3 mid = start.clone().lerp(lie(low, r * 0.1), 0.5);
  const Vec3 p1 = lie(mid, r * 0.13);
  const Vec3 p2 = lie(mid.clone().lerp(low, 0.6), r * 0.1);
  const Vec3 p3 = lie(low, r * 0.09);
  end({start, p1, p2, p3}, f.n.clone().lerp(n0, 0.5).normalize());
  const Vec3 g = start.clone().add(Vec3(-r * 0.12, -r * 0.05, 0)), low2 = v3(T(-0.05, -0.08, 0.19));
  const Vec3 g1 = lie(g.clone().lerp(low2, 0.55), r * 0.16);
  const Vec3 g2 = lie(low2, r * 0.12);
  end({g, g1, g2}, f.n.clone().add(Vec3(-0.2, 0, 0)).normalize());
}

RingPoint harness(Kit& k, std::string_view strap, std::string_view metal, const Vec3& front, const Vec3& behind, double wide) {
  const TrunkFrame T = trunk(k);
  const InTrunk in = inTrunk(k);
  const double g = k.need("girth").r, l = clamp(v3(k.j("Body")).distanceTo(v3(k.j("Chest"))) / 0.115, 0.5, 1);
  const auto& S = k.trunkAt;
  const auto lie = [&](double x, double y, double z) { const Onto q = k.flesh.onto(T(x, y, z * l), true); return Vec3(q.p.clone().addScaledVector(q.n, 0.004)); };
  const Onto m = k.flesh.onto(T(0, -0.8 * g, 0.21 * l), true);
  const Vec3 hub = m.p.clone().addScaledVector(m.n, 0.006);
  const auto out = [&](const Vec3& p) { return Vec3(p.clone().sub(v3(T(0, 0, in(p)[1]))).normalize()); };
  k.sides([&](int s) {
    const auto M = [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); };
    Pts over{M(front)}, back{hub};
    over.push_back(lie(s * g * 0.42, g * 0.75, 0.2));
    over.push_back(lie(s * g * 0.62, g * 0.25, 0.25));
    over.push_back(lie(s * g * 0.36, -g * 0.42, 0.245));
    over.push_back(hub);
    back.push_back(lie(s * g * 0.5, -g * 0.85, 0.13));
    back.push_back(lie(s * g * 0.95, -g * 0.5, 0.04));
    back.push_back(lie(s * g * 0.9, g * 0.3, -0.02));
    back.push_back(M(behind));
    // (flat on the body all the way: bit by bit, each with the way out there)
    for (const Pts* pts : {&over, &back}) {
      const Curve c = curve(*pts);
      constexpr int n = 14;
      const List<Vec3> line = filled(n + 1, [&](int i) {
        const Vec3 p = c(double(i) / n);
        const Onto q = k.flesh.onto(p, true);
        const double d = p.clone().sub(q.p).dot(q.n);
        return i > 1 && i < n - 1 && d < 0.02 ? Vec3(q.p.clone().addScaledVector(q.n, max(d, 0.004))) : p;
      });
      ribbonOn(k, strap, line, mapped(line, out), wide, 0.0035, S);
      flat(k, line, wide * 1.6);
    }
  });
  loop(k, metal, circle(hub.clone().addScaledVector(m.n, 0.003), m.n, wide * 0.95), wide * 0.2, S(hub));
  return {hub, m.n};
}
void ribbonOn(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& out, double wide, double thick, const SkinAt& skin) {
  constexpr V2 prof[] = {{-1, 0}, {-1, 0.8}, {-0.8, 1}, {0.8, 1}, {1, 0.8}, {1, 0}};
  constexpr int cols = 6;
  const int n = int(pts.size());
  Floats P(n * cols * 3), N(P.size());
  const List<Skin> sk = mapped(pts, [&](const Vec3& p) { return skin(p); });
  for (int i = 0; i < n; i++) {
    const Vec3 t = pts[min(n - 1, i + 1)].clone().sub(pts[max(0, i - 1)]).normalize(), o = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), x = Vec3().crossVectors(o, t);
    for (int j = 0; j < cols; j++) {
      const auto [a, b] = prof[j];
      const int m = (i * cols + j) * 3;
      pts[i].clone().addScaledVector(x, a * wide * 0.5).addScaledVector(o, b * thick).toArray(P, m);
      Vec3(o.x + a * 0.4 * x.x, o.y + a * 0.4 * x.y, o.z + a * 0.4 * x.z).toArray(N, m);
    }
  }
  addGrid(k.sink(channel), n, cols, P, [&](int i, int) -> const Skin& { return sk[i]; }, {.hint = &N});
}
void bale(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const Skin& skin, double hard, const Fn<void(Vec3& p)>& warp) {
  const auto s = [&](double v) { return sign(v) * pow(abs(v), hard); };
  ball(k.sink(channel), m.clone().scale(v3(r)), skin, {.rows = 14, .cols = k.n(24), .warp = [&](Vec3& p) { p.set(s(p.x), s(p.y), s(p.z)); if (warp) warp(p); }});
}
Shank shankOf(Kit& k, const Str& side, double f) {
  const Vec3 a = v3(k.j(side + "Foot")), b = v3(k.j(side + "Toe")), p = a.clone().lerp(b, f);
  const auto h = k.flesh.hit(p, {side == "Left" ? 1.0 : -1.0, 0, 0}, 0.1);
  return {p, a.clone().sub(b).normalize(), h ? h->distanceTo(p) : 0.02};
}
void flat(Kit& k, const List<Vec3>& at, double near) {
  press(k, [&](const Vec3& p, std::string_view) { for (const Vec3& q : at) if (q.distanceToSquared(p) < near * near) return 1.0; return -1.0; }, {"body", "hackle", "head", "ruff"});
}

namespace {

/** The eye on its left, and the way it looks. */
struct Eye { Vec3 e, n; };
Eye EYE(const Kit& k) {
  const Vec3 e = v3(k.j("LeftEye")), n = k.flesh.normal(e);
  return {e, Vec3(max(0.4, n.x), n.y * 0.3, max(0.2, n.z)).normalize()};
}
/** Feathers on the leg pressed flat about a band. */
void flatLeg(Kit& k, const Vec3& at, double near) { press(k, [&](const Vec3& p, std::string_view part) { return part == "shank" && p.distanceTo(at) < near ? 1.0 : -1.0; }, {"fluff", "boot"}); }
/** Where the eye is from a middle of the head, degrees: round from ahead, down from the top. */
struct EyeAngles { double a, t; };
EyeAngles anglesOf(const Vec3& e, const Vec3& c) { const Vec3 d = e.clone().sub(c); return {atan2(d.x, d.z) * 57.3, acos(d.y / d.length()) * 57.3}; }

void hood(Kit& k) {
  const double hs = headOf(k.traits), r = 0.021 * hs;
  const bool vult = k.opt("build") == "vulture";
  const V3 c = k.local("Head", hs)(0, 0.012, vult ? 0.075 : 0.034);
  const Vec3 e = EYE(k).e, mir(-e.x, e.y, e.z);
  const EyeAngles eye = anglesOf(e, v3(c));
  const Skin H = k.on("Head");
  const Shell s = shell(k, "hood", {
    .at = c, .low = [=](double a) { return lerp(vult ? 57 : 60, 121, smoothstep(vult ? 24 : 21, 52, abs(a))) - 8 * smoothstep(120, 180, abs(a)); },
    .off = 0.0045 * hs, .thick = 0.004 * hs, .far = 0.105 * hs, .room = {{e, r * 1.24}, {mir, r * 1.24}},
  });
  rimmed(k, "trim", s, 0.0036 * hs);
  // two pieces of another colour over the eyes, let in with a welt; the seam from the beak over the crown
  for (int g : {1, -1}) {
    const RingPoint q = s.on(eye.a * g, eye.t, -0.0055 * hs);
    const double R = 0.033 * hs;
    k.bead("panel", q.p, {R, R, 0.0135 * hs}, H, {.rows = 10, .cols = 22, .turn = facing(q.n)});
    loop(k, "trim", circle(q.p.clone().addScaledVector(q.n, 0.001), q.n, R, 26), 0.0027 * hs, H);
    // (a sun stamped in it)
    const Mat4 m = upright(q.p.clone().addScaledVector(q.n, 0.0125 * hs), q.n, R);
    for (int i = 0; i < 8; i++) {
      const double w = (i / 8.0) * TAU;
      const auto P = [&](double l, double y) { return Vec3(Vec3(sin(w) * l, y, cos(w) * l).applyMatrix4(m)); };
      k.cord("thread", {P(0.22, 0.02), P(0.44, 0.0), P(0.68, -0.08)}, Girth(0.0012 * hs, 0.0026 * hs), H, {.cols = 5});
    }
  }
  Pts seam;
  for (double t : {50, 34, 17, 0}) seam.push_back(s.on(0, t, -0.001).p);
  for (double t : {18, 40, 62, 84, 104}) seam.push_back(s.on(180, t, -0.001).p);
  k.cord("hood", seam, Girth(0.0026 * hs, 0.0042 * hs), H, {.cols = 6});
  for (int i = 0; i < 11; i++) for (int g : {1, -1}) {
    const double t = -46 + i * 15, a = t < 0 ? 0 : 180;
    const auto f = [&](double x, double u) { return Vec3(s.on(a, abs(u), 0.0006 * hs).p.addScaledVector(X, x * hs)); };
    k.cord("thread", {f(g * 0.0082, t), f(g * 0.0086, t + 3.6), f(g * 0.0082, t + 7.2)}, 0.0016 * hs, H, {.cols = 5});
  }
  // the braces: pulled, they shut it; two thongs with a slit and a knot
  k.sides([&](int g) {
    const RingPoint a = s.on(152 * g, 96, 0.001), b = s.on(168 * g, 112, 0.004);
    ribbonOn(k, "brace", {a.p, b.p, b.p.clone().add(Vec3(g * 0.008 * hs, -0.022 * hs, -0.022 * hs)), b.p.clone().add(Vec3(g * 0.02 * hs, -0.05 * hs, -0.036 * hs))}, {a.n, b.n, Vec3(0, 0.3, -1), Vec3(0, 0.3, -1)}, 0.0085 * hs, 0.002 * hs, H);
    k.bead("knot", a.p, 0.0046 * hs, H, {.rows = 5, .cols = 8});
    k.bead("brace", b.p.clone().add(Vec3(g * 0.02 * hs, -0.051 * hs, -0.036 * hs)), 0.006 * hs, H, {.rows = 5, .cols = 8});
  });
  // the plume, bound with wire
  const RingPoint q = s.on(180, 10);
  const Vec3 up = q.n.clone().add(Vec3(0, 0, -0.35)).normalize(), root = q.p.clone().addScaledVector(up, 0.022 * hs);
  lathe(k.sink("knot"), {{1.35, 0}, {1.3, 0.4}, {0.86, 0.75}, {1.05, 1.1}, {0.8, 1.45}, {0.98, 1.8}, {0.7, 2.2}, {0.001, 2.3}}, upright(q.p.clone().addScaledVector(q.n, -0.003), up, 0.0125 * hs), H, {.cols = 14});
  for (int i = 0; i < 17; i++) {
    const double w = i * 2.4, o = sqrt(i / 17.0);
    k.lock(root, up.clone().add(Vec3(sin(w) * 0.42 * o, 0.1, cos(w) * 0.42 * o - 0.22)).normalize(), {.len = lerp(0.18, 0.115, o) * hs, .wide = 0.0135 * hs, .thick = 0.35, .droop = 0.5, .skin = H, .sink = "plume", .belly = 0.62});
  }
}

void helmet(Kit& k) {
  const double hs = headOf(k.traits);
  const bool vult = k.opt("build") == "vulture";
  const auto h = k.local("Head", hs);
  const V3 c = h(0, 0.012, vult ? 0.06 : 0.03);
  const EyeAngles eye = anglesOf(EYE(k).e, v3(c));
  const Skin H = k.on("Head");
  // over the eye, down behind it to a cheek piece, and a peak over the beak
  const Shell s = shell(k, "steel", {
    .at = c,
    .low = [=](double a0) {
      const double a = abs(a0), brow = eye.t - 25;
      return brow + (vult ? 0 : 9) * (1 - smoothstep(4, 16, a)) + (118 - brow) * smoothstep(eye.a + 22, eye.a + 36, a) * (1 - smoothstep(118, 134, a)) + (103 - brow) * smoothstep(118, 134, a);
    },
    .off = 0.007 * hs, .thick = 0.006 * hs, .stiff = 8, .far = 0.1 * hs,
  });
  rimmed(k, "brass", s, 0.0044 * hs, 72);
  Pts line;
  for (double t : {46, 32, 16, 0}) line.push_back(s.on(0, t, -0.001).p);
  for (double t : {16, 34, 52, 70, 88}) line.push_back(s.on(180, t, -0.001).p);
  const Curve ridge = curve(line);
  k.cord("brass", line, Girth(0.007 * hs, 0.0085 * hs), H, {.cols = 8});
  // the brush: standing in the ridge, longest over the crown, laid back by the wind
  for (int i = 0; i <= 26; i++) for (int g : {-1, 0, 1}) {
    const double f = clamp((i + 0.3 * g) / 26, 0, 1);
    const Vec3 p = ridge(lerp(0.06, 0.94, f)), t = ridge(min(1.0, f + 0.05)).sub(ridge(max(0.0, f - 0.05))).normalize();
    Vec3 n(0, -t.z, t.y);
    if (n.y < 0 && f < 0.6) n.negate();
    if (n.z > 0 && f > 0.6) n.negate();
    k.lock(p.clone().addScaledVector(X, g * 0.0036 * hs), n.addScaledVector(t, 0.32).addScaledVector(X, g * 0.1).normalize(), {.len = lerp(0.034, 0.062, sin(PI * min(1.0, f * 0.75 + 0.2))) * hs, .wide = 0.0072 * hs, .thick = 0.8, .droop = 0.08, .skin = H, .sink = "brush", .belly = 0.7});
  }
  for (int g : {1, -1}) {
    for (int i = 0; i < 5; i++) { const double a = lerp(eye.a - 26, eye.a + 14, i / 4.0); const RingPoint q = s.on(a * g, s.low(a) - 8); k.bead("brass", q.p, {0.0042 * hs, 0.0042 * hs, 0.0028 * hs}, H, {.rows = 5, .cols = 8, .turn = facing(q.n)}); }
    // the cheek piece hangs on a disc
    const RingPoint q = s.on(97 * g, 72);
    k.bead("brass", q.p, {0.0125 * hs, 0.0125 * hs, 0.0046 * hs}, H, {.rows = 7, .cols = 14, .turn = facing(q.n)});
    k.bead("steel", q.p.clone().addScaledVector(q.n, 0.0036 * hs), {0.006 * hs, 0.006 * hs, 0.003 * hs}, H, {.rows = 5, .cols = 10, .turn = facing(q.n)});
  }
  const RingPoint a = s.on(100, 114), b = s.on(-100, 114);
  const Onto low = k.flesh.onto(h(0, -0.075, vult ? 0.06 : 0.07));
  const auto on = [&](double x, double y) { const Onto q = k.flesh.onto(h(x, y, 0.05)); return Vec3(q.p.clone().addScaledVector(q.n, 0.006)); };
  const Vec3 left = on(0.05, -0.045);
  const Vec3 right = on(-0.05, -0.045);
  ribbonOn(k, "strap", {a.p, left, low.p.clone().addScaledVector(low.n, 0.006), right, b.p}, {a.n, Vec3(0.8, -0.5, 0.2), low.n, Vec3(-0.8, -0.5, 0.2), b.n}, 0.015 * hs, 0.004 * hs, H);
}

void breastplate(Kit& k) {
  const InTrunk L = inTrunk(k);
  const TrunkFrame T = trunk(k);
  const double w = k.need("girth").r / 0.14;
  const auto& S = k.trunkAt;
  const auto inside = [&](const Vec3& p, std::string_view part) {
    if (part != "trunk" && part != "neck") return -0.02;
    const auto [y, z] = L(p);
    const double x = abs(p.x);
    return min(0.012 * w - y - 0.35 * max(0.0, x - 0.06 * w), z - 0.015 + 0.055 * max(0.0, 1 - x / (0.1 * w)), 0.3 - z + 0.35 * x, (0.125 * w - x) * 0.8);
  };
  press(k, [&](const Vec3& p, std::string_view part) { return inside(p, part) + 0.02; }, {"body", "hackle", "ruff"});
  const auto at = [&](double x, double y, double z, double off) { const Onto q = k.flesh.onto(T(x, y, z), true); return RingPoint{q.p.clone().addScaledVector(q.n, off), q.n}; };
  // (from edge to edge of it over the back; what lies under a strap lies down)
  const Vec3 o = v3(T(0, 0, 0));
  auto girt = k.strap("strap", T(0, 0, 0.045), v3(T(0, 0, 1)).sub(o), {.wide = 0.03 * w, .thick = 0.005, .off = 0.002, .arc = V2{-122, 122}});
  const auto top = k.strap("strap", T(0, 0.02, 0.2), v3(T(0, 0.45, 1)).sub(o), {.wide = 0.026 * w, .thick = 0.005, .off = 0.002, .arc = V2{-104, 104}});
  girt.insert(girt.end(), top.begin(), top.end());
  flat(k, girt, 0.03 * w);
  buckle(k, "brass", top[int(round(top.size() * 0.62))], 0.028 * w, X, S(top[0].p));
  for (const auto& l : cloth(k, "steel", 0.011, inside)) hem(k, "brass", l, 0.0062);
  // the keel, two ribs beside it, and a sun where they meet
  k.cord("steel", mapped(List<double>{0.27, 0.21, 0.15, 0.1, 0.06}, [&](double z) { return at(0, -0.3, z, 0.012).p; }), Girth(0.011 * w, 0.009 * w), S, {.cols = 8});
  for (int s : {1, -1}) for (const V2& rib : {V2{0.036, 0.085}, V2{0.068, 0.1}}) {
    const double d = rib[0];
    k.cord("steel", mapped(List<double>{0, 0.33, 0.66, 1}, [&](double f) { return at(s * d * w * (0.55 + 0.45 * sin(PI * (0.2 + 0.7 * f))), -0.12 * w * (1 - d * 3), lerp(0.225, rib[1], f), 0.0115).p; }), Girth(0.0045, 0.0055), S, {.cols = 6});
  }
  const RingPoint m = at(0, -0.055 * w, 0.225, 0.017);
  const double R = 0.03 * w;
  const Skin skin = S(m.p);
  k.bead("brass", m.p, {R * 0.6, R * 0.6, R * 0.32}, skin, {.rows = 8, .cols = 18, .turn = facing(m.n)});
  const Mat4 M = upright(m.p.clone().addScaledVector(m.n, 0.001), m.n, R);
  for (int i = 0; i < 12; i++) {
    const double q = (i / 12.0) * TAU, l = i % 2 ? 1.05 : 1.45;
    const auto P = [&](double r, double y) { return Vec3(Vec3(sin(q) * r, y, cos(q) * r).applyMatrix4(M)); };
    k.spike("brass", {P(0.5, 0.05), P(l * 0.75, 0.02), P(l, -0.04)}, R * 0.15, skin, {.cols = 6, .steps = 4});
  }
  k.sides([&](int s) {
    for (const auto& [y, z] : {V2{-0.012, 0.21}, V2{-0.018, 0.06}}) { const RingPoint q = at(s * 0.12 * w, y * w, z, 0.013); k.bead("brass", q.p, {0.0068, 0.0068, 0.005}, S(q.p), {.rows = 5, .cols = 9, .turn = facing(q.n)}); }
  });
}

void goggles(Kit& k) {
  const auto eye = EYE(k);
  const Vec3 &e = eye.e, &n = eye.n;
  const Skin H = k.on("Head");
  const double r = max(k.need("hat").r * 0.56, 0.02);
  press(k, [&](const Vec3& p, std::string_view part) { return part != "trunk" && abs(p.y - e.y) < r * 0.5 && p.z < e.z ? 1.0 : -1.0; }, {"head", "hackle", "crest"});
  const auto band = k.strap("strap", {0, e.y, e.z - e.x * 0.75}, {0, 1, -0.05}, {.wide = r * 0.62, .thick = r * 0.12, .off = r * 0.05, .arc = V2{62, 298}, .skin = [&](const Vec3&) { return H; }});
  buckle(k, "frame", band[int(round(band.size() * 0.3))], r * 0.62, UP, H);
  k.sides([&](int s) {
    const Vec3 N(n.x * s, n.y, n.z), at(e.x * s, e.y, e.z);
    const Mat4 m = upright(at.clone().addScaledVector(N, r * 0.28), N, r);
    lathe(k.sink("pad"), {{0.8, -0.75}, {1.02, -0.55}, {1.08, -0.2}, {1.0, 0.08}, {0.9, 0.1}}, m, H, {.cols = k.n(24)});
    lathe(k.sink("frame"), {{1.0, 0.02}, {1.1, 0.08}, {1.12, 0.34}, {1.02, 0.44}, {0.84, 0.44}, {0.82, 0.3}}, m, H, {.cols = k.n(26)});
    lathe(k.sink("glass"), {{0.86, 0.3}, {0.6, 0.42}, {0.3, 0.48}, {0.001, 0.5}}, m, H, {.cols = 20});
    for (int i = 0; i < 6; i++) { const double q = (i / 6.0) * TAU + 0.4; k.bead("frame", Vec3(sin(q) * 0.94, 0.46, cos(q) * 0.94).applyMatrix4(m), r * 0.07, H, {.rows = 4, .cols = 6}); }
  });
  // the bridge over the root of the beak
  const auto hit = k.flesh.hit({0, e.y - r * 0.2, e.z}, {0, 1, 0.9});
  const Vec3 top = hit ? *hit : Vec3(0, e.y + r * 0.6, e.z + r), side = e.clone().addScaledVector(n, r * 0.4).add(Vec3(-n.z, 0, n.x).multiplyScalar(r * 0.98));
  const double y = max(top.y, e.y), z = max(top.z, side.z);
  k.cord("frame", {side, {side.x * 0.5, y + r * 0.2, z + r * 0.05}, {0, y + r * 0.26, z + r * 0.08}, {-side.x * 0.5, y + r * 0.2, z + r * 0.05}, {-side.x, side.y, side.z}}, r * 0.085, H, {.cols = 6});
}

void satchel(Kit& k) {
  const TrunkFrame T = trunk(k);
  const double g = k.need("girth").r, z0 = 0.1, a = g * 0.4, b = g * 0.42, d = g * 0.24;
  const Skin S = k.on("Chest");
  const Vec3 o = v3(T(0, 0, 0)), up = v3(T(0, 1, 0)).sub(o), fw = v3(T(0, 0, 1)).sub(o);
  const auto hit = k.flesh.hit(T(0, 0, z0), up, 0.4, true);
  const Vec3 top = hit ? *hit : v3(T(0, 0.1, z0));
  const Mat4 m = Mat4().makeBasis(X, up, fw).setPosition(top.clone().addScaledVector(up, d * 0.72));
  const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x * a, y * d, z * b).applyMatrix4(m)); };
  press(k, [&](const Vec3& p, std::string_view) { const Vec3 q = p.clone().sub(top); return min(a * 1.1 - abs(q.x), b * 1.15 - abs(q.dot(fw)), 0.05 - abs(q.dot(up))); }, {"body", "hackle", "ruff"});
  bale(k, "bag", m, {a, d, b}, S, 0.5, [](Vec3& p) { p.x *= 1 + 0.08 * (1 - p.z); });
  // the flap: over the head's end and down the outside, its corners round
  ribbonOn(k, "flap", {P(0, 0.1, 1.06), P(0, 0.75, 1.03), P(0, 1.06, 0.72), P(0, 1.1, 0.2), P(0, 1.1, -0.3), P(0, 1.06, -0.52)}, {fw, fw.clone().add(up).normalize(), up, up, up, up}, a * 2.02, d * 0.1, S);
  k.cord("strap", mapped(List<double>{-1, -0.6, 0, 0.6, 1}, [&](double x) { return P(x, 1.13, -0.52 - 0.06 * (1 - x * x)); }), d * 0.07, S, {.cols = 6});
  for (int s : {1, -1}) {
    ribbonOn(k, "strap", {P(s * 0.52, 1.17, 0.5), P(s * 0.52, 1.21, 0), P(s * 0.52, 1.2, -0.5), P(s * 0.52, 1.12, -0.78), P(s * 0.52, 0.75, -1.0)}, {up, up, up, up, fw.clone().negate().add(up).normalize()}, a * 0.24, d * 0.09, S);
    buckle(k, "metal", {P(s * 0.52, 1.32, -0.36), up}, a * 0.36, fw, S);
  }
  // the blanket, rolled, behind the neck
  const double R = d * 0.52;
  const auto c = [&](double x) { return Vec3(P(x, 0.62, 1.12).addScaledVector(fw, R)); };
  k.cord("roll", mapped(List<double>{-1.16, -0.6, 0, 0.6, 1.16}, c), R, S, {.cols = 14});
  for (int s : {1, -1}) {
    loop(k, "strap", circle(c(s * 0.55), X, R * 1.05, 14), Girth(R * 0.1, R * 0.26), S);
    k.cord("flap", filled(16, [&](int i) { const double q = i * 0.85, r = R * (0.92 - i * 0.055); return Vec3(c(s * 1.17).addScaledVector(up, cos(q) * r).addScaledVector(fw, sin(q) * r).addScaledVector(X, s * R * 0.03)); }), R * 0.055, S, {.cols = 5});
  }
  harness(k, "strap", "metal", P(0.8, -0.35, 0.95), P(0.85, -0.45, -0.8), g * 0.13);
}

void jesses(Kit& k) {
  k.sides([&](int s, const Str& side) {
    const Shank leg = shankOf(k, side, 0.52);
    const Vec3 &p = leg.p, &up = leg.up;
    const double r = leg.r, q = (r / 0.022) * 1.3;
    const Skin F = k.on(side + "Foot");
    const auto foot = [&](const Vec3&) { return F; };
    flatLeg(k, p, 0.045 * q);
    const auto ring = k.strap("cuff", p, up, {.wide = 0.03 * q, .thick = 0.005 * q, .off = 0.001, .cols = 20, .limbs = true, .skin = foot});
    const auto of = [&](double f) -> const RingPoint& { return ring[int(round(ring.size() * f))]; };
    const RingPoint &back = of(0.5), &out = of(s > 0 ? 0.25 : 0.75);
    for (int e : {1, -1}) k.strap("thong", p.clone().addScaledVector(up, e * 0.0135 * q), up, {.wide = 0.0042 * q, .thick = 0.0068 * q, .off = 0.001, .cols = 20, .limbs = true, .round = true, .skin = foot});
    buckle(k, "bell", of(s > 0 ? 0.08 : 0.92), 0.016 * q, up, F);
    k.cord("thong", {out.p, out.p.clone().addScaledVector(out.n, 0.006 * q).add(Vec3(0, 0.002, 0.004)), p.clone().addScaledVector(up, 0.012 * q).add(Vec3(s * (r + 0.02 * q), 0, r * 0.6))}, 0.0028 * q, F);
    // the thongs hang from the back of the anklet and curl on the way down
    const Vec3& b = back.p;
    const double L = b.y - max(0.012, b.y - 0.09);
    for (int e : {1, -1}) {
      const Vec3 n = Vec3(e * 0.4, 0.2, -1).normalize();
      ribbonOn(k, "thong", {b, b.clone().add(Vec3(e * 0.006 * q, -L * 0.2, -0.02 * q)), b.clone().add(Vec3(e * 0.01 * q, -L * 0.62, -0.03 * q)), b.clone().add(Vec3(e * 0.016 * q, -L * 0.96, -0.052 * q))}, {n, n, n, n}, 0.0105 * q, 0.0025 * q, F);
    }
    k.bead("thong", b, 0.006 * q, F, {.rows = 5, .cols = 8});
    // a bell in its own loop above it, with a slit and a clapper's eyes
    const Vec3 at = p.clone().addScaledVector(up, 0.004 * q).add(Vec3(s * (r + 0.02 * q), -0.012 * q, r * 0.6));
    const double R = 0.0155 * q;
    k.bead("bell", at, R, F, {.rows = 10, .cols = 16});
    loop(k, "bell", circle(at, UP, R * 1.02), R * 0.09, F);
    const Vec3 N(s * 0.8, 0, 0.6), x = Vec3(0, 1, 0).cross(N), low(0, -R * 0.42, 0);
    const auto onBell = [&](Vec3 v) { return Vec3(v.sub(at).normalize().multiplyScalar(R * 0.99).add(at)); };
    k.cord("dark", mapped(List<double>{-1, -0.4, 0.4, 1}, [&](double f) { return onBell(at.clone().addScaledVector(N, R * (0.99 - 0.36 * f * f)).addScaledVector(x, R * 0.72 * f).add(low)); }), R * 0.1, F, {.cols = 5});
    for (double f : {-0.78, 0.78}) k.bead("dark", onBell(at.clone().add(low).addScaledVector(N, R * 0.62).addScaledVector(x, R * f)), R * 0.17, F, {.rows = 4, .cols = 7});
  });
}

void tube(Kit& k) {
  const Shank leg = shankOf(k, "Left", 0.42);
  const Vec3 &p = leg.p, &up = leg.up;
  const Skin F = k.on("LeftFoot");
  const double r = leg.r, q = clamp(r / 0.016, 0.7, 1.6), R = 0.0145 * q, L = 0.036 * q;
  const Vec3 at = p.clone().add(Vec3(r + R * 1.08, 0, 0.002));
  const Mat4 m = upright(at, up);
  flatLeg(k, p, 0.05 * q);
  lathe(k.sink("brass"), {{0.001, -L}, {R * 0.8, -L}, {R, -L * 0.94}, {R, L * 0.9}, {R * 0.82, L * 0.94}, {R * 0.8, L * 0.8}, {0.001, L * 0.8}}, m, F, {.cols = 18});
  for (double y : {-0.62, 0.62}) loop(k, "brass", circle(at.clone().addScaledVector(up, y * L), up, R * 1.02), R * 0.11, F);
  lathe(k.sink("cap"), turned({{R * 1.02, -L * 0.72}, {R * 1.12, -L * 0.78}, {R * 1.1, -L * 1.04}, {R * 0.7, -L * 1.16}, {0.001, -L * 1.18}}), m, F, {.cols = 18});
  // the letter: a roll with its end free
  lathe(k.sink("paper"), {{R * 0.62, L * 0.4}, {R * 0.64, L * 1.52}, {R * 0.5, L * 1.53}, {R * 0.48, L * 1.0}, {0.001, L}}, m, F, {.cols = 16});
  k.cord("paper", filled(11, [&](int i) { return Vec3(Vec3(cos(i * 0.8) * R * (0.42 - i * 0.03), L * 1.46, sin(i * 0.8) * R * (0.42 - i * 0.03)).applyMatrix4(m)); }), Girth(L * 0.05, R * 0.05), F, {.cols = 5});
  k.bead("wax", Vec3(R * 0.62, L * 1.24, R * 0.2).applyMatrix4(m), {R * 0.3, R * 0.3, R * 0.14}, F, {.rows = 6, .cols = 11, .warp = [](Vec3& e) { const double a = atan2(e.y, e.x); e.x *= 1 + 0.12 * sin(a * 5), e.y *= 1 + 0.12 * sin(a * 5); }, .turn = facing(Vec3(1, 0, 0.32).normalize())});
  // two straps round the leg and the case
  for (double y : {-0.28, 0.28}) {
    const Mat4 M = upright(p.clone().addScaledVector(up, y * L), up);
    const double a0 = r * 1.12 + 0.0015, x1 = r + R * 1.08;
    List<Vec3> pts;
    for (int i = 0; i <= 10; i++) { const double w = PI * (0.5 + i / 10.0); pts.push_back(Vec3(-sin(w - PI / 2) * a0, 0, cos(w - PI / 2) * a0 * 1.12)); }
    for (int i = 0; i <= 10; i++) { const double w = (PI * i) / 10; pts.push_back(Vec3(x1 + sin(w) * R * 1.1, 0, -cos(w) * R * 1.1)); }
    for (Vec3& e : pts) e.applyMatrix4(M);
    loop(k, "strap", pts, Girth(0.0022 * q, 0.0058 * q), F);
  }
}

List<WearDef> wardrobe() {
  const List<Str> KIN{"eagle", "owl", "crow"};
  return {
    {.id = "eagle-hood", .label = "Falconer's hood", .about = "Tooled leather over the eyes, a plume to lift it off by, two braces at the back. What it does not see does not trouble it.", .slot = "head",
     .channels = {{"hood", {"leather", "#7c2f28"}}, {"panel", {"leather", "#2f5d4f"}}, {"trim", {"leather", "#d8b36a"}}, {"brace", {"leather", "#4a2f22"}}, {"knot", {"metal", "#d9ab45"}}, {"plume", {"hair", "#f0e6d0"}}, {"thread", {.kind = "leather", .color = "#ecd9a6", .ink = false}}}, .build = hood},
    {.id = "eagle-helmet", .label = "Crested helmet", .about = "Steel with cheek pieces, a brass rim and a brush of red horsehair. For standing on standards.", .slot = "head",
     .channels = {{"steel", {"metal", "#9aa3ab"}}, {"brass", {"metal", "#d2a03c"}}, {"brush", {"hair", "#a92f2a"}}, {"strap", {"leather", "#4a2f22"}}}, .build = helmet},
    {.id = "eagle-breastplate", .label = "Breastplate", .about = "Hammered steel with a keel like its own breastbone and a brass sun on it, on two straps.", .slot = "body",
     .channels = {{"steel", {"metal", "#9aa3ab"}}, {"brass", {"metal", "#d2a03c"}}, {"strap", {"leather", "#5a3626"}}}, .build = breastplate},
    {.id = "eagle-goggles", .label = "Flying goggles", .about = "Two brass cups with amber glass, a strap round the back of the head. For the dive.", .slot = "face",
     .channels = {{"frame", {"metal", "#c79a45"}}, {"pad", {"leather", "#3e2a20"}}, {"glass", {"glass", "#e2a640", 0.5}}, {"strap", {"leather", "#5d3b2a"}}}, .for_ = {"eagle", "crow"}, .build = goggles},
    {.id = "eagle-scarf", .label = "Woollen scarf", .about = "Knitted in stripes, twice round and knotted: it is cold up there.", .slot = "neck",
     .channels = {{"yarn", {"knit", "#2f6f8f"}}, {"stripe", {"knit", "#f1e3c6"}}}, .for_ = KIN, .build = scarf},
    {.id = "eagle-satchel", .label = "Courier's pack", .about = "A leather pack with two buckles and a blanket roll, on a harness that leaves the wings alone.", .slot = "back",
     .channels = {{"bag", {"leather", "#8a5a34"}}, {"flap", {"leather", "#6d4327"}}, {"roll", {"stripe", "#4f7a5b"}}, {"strap", {"leather", "#4a2f22"}}, {"metal", {"metal", "#d0a04a"}}}, .for_ = KIN, .build = satchel},
    {.id = "eagle-jesses", .label = "Jesses and bells", .about = "An anklet on each leg, two thongs and a round bell, so that it can be found again in a wood.", .slot = "feet",
     .channels = {{"cuff", {"leather", "#8a4a2c"}}, {"thong", {"leather", "#5a3322"}}, {"bell", {"metal", "#d9b04a"}}, {"dark", {"metal", "#4a3a1c"}}}, .build = jesses},
    {.id = "eagle-tube", .label = "Message tube", .about = "A brass case on the left leg with a letter rolled up in it, sealed with red wax.", .slot = "feet",
     .channels = {{"brass", {"metal", "#d0a04a"}}, {"cap", {"leather", "#7a2c26"}}, {"strap", {"leather", "#4a2f22"}}, {"paper", {"cloth", "#f2e7cc"}}, {"wax", {"plastic", "#b3231f"}}}, .for_ = KIN, .build = tube},
  };
}

// ---- the animal ------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const BirdJoints j = jointsOf(t);
  const double h = headOf(t);
  Skel s = bird(j, BUILDS().at(t.options["build"]).ways, 1);
  if (t.options["crest"] != "none") s.bone("Crest", "Head", {0, j.head[0] + 0.05 * h, j.head[1] - 0.02 * h}), dangle(s, {{"Crest", 0.4}});
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), hs = headOf(k.traits), br = k.b("brow");
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  const Str kind = k.opt("build");
  const V3 tl = k.j("Tail1");
  const List<Str>& necks = k.skel.roles.neck;
  const List<V3> n = mapped(necks, [&](const Str& b) { return k.j(b); });
  f.cell = 0.0135;
  const double big = kind == "falcon" ? 0.95 : kind == "runner" ? 0.86 : 1.02, b1 = kind == "vulture" ? 1.12 : 1;
  const auto G = [&](double x, double u, double d) { return Radius(x * w * big, u * big, d * (0.35 + 0.65 * w) * big); };
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = {
    {T(0, 0.012, 0.25), G(0.088, 0.075, 0.09)},
    {T(0, -0.006, 0.16), G(0.142, 0.112 * b1, 0.15)},
    {T(0, -0.02, 0.03), G(0.155, 0.112 * b1, 0.158)},
    {T(0, -0.02, -0.11), G(0.134, 0.095, 0.16)},
    {{0, tl[1] + 0.006, tl[2] + 0.012}, {0.056, 0.046}},
  }, .k = 0.05});
  // two slabs of flight muscle with the keel between them, and the shoulders over the back
  f.both([&] { f.ball({.part = "trunk", .bone = "Chest", .at = T(0.058 * w, -0.07 * big, 0.12), .r = {0.076 * w * big, 0.08 * big, 0.13 * big}, .k = 0.06}); });
  // the belly goes down between the legs in one line with the breast
  f.ball({.part = "trunk", .bone = "Body", .at = T(0, -0.092 * big, -0.01), .r = {0.112 * w * big, 0.095 * big, 0.185 * big}, .k = 0.06});
  f.both([&] { f.ball({.part = "trunk", .bone = "Chest", .at = T(0.075 * w, 0.055 * big * b1, 0.13), .r = {0.06 * w, 0.055 * b1, 0.1}, .k = 0.05}); });
  const List<Str> spine = listOf<Str>("Chest", necks, "Head");
  if (kind == "vulture") {
    // the bare neck comes out of the hump low down; its folds
    f.tube({.part = "neck", .bones = spine, .keys = {{{0, n[0][1] - 0.02, n[0][2] - 0.02}, 0.085}, {n[1], 0.052}, {n[2], 0.042}, {n[3], 0.04}, {h(0, 0.008, 0.0), 0.042 * hs}}, .k = 0.035});
    f.ball({.part = "head", .bone = "Head", .at = h(0, 0.02, 0.05), .r = {0.05 * hs, 0.05 * hs, 0.082 * hs}, .k = 0.035 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0, 0.006, 0.112), .r = {0.034 * hs, 0.037 * hs, 0.05 * hs}, .k = 0.03 * hs});
    f.both([&] { f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.036, 0.05, 0.122), max(0.008 * hs * br, 0.003)}, {h(0.05, 0.055, 0.088), max(0.0115 * hs * br, 0.003)}, {h(0.047, 0.045, 0.045), max(0.007 * hs * br, 0.003)}}, .k = 0.012 * hs}); });
  } else {
    const double thick = kind == "runner" ? 0.72 : 1;
    const int top = int(n.size()) - 1;
    List<TubeKey> neck{{{0, n[0][1] - 0.045, n[0][2] - 0.02}, {0.122 * w * thick, 0.112}}};
    for (int i = 0; i < top; i++) neck.push_back({n[i + 1], lerp(0.1, 0.078 * hs, top > 1 ? double(i) / (top - 1) : 0.5) * thick});
    neck.push_back({h(0, 0.006, 0.0), 0.07 * hs * lerp(1, thick, 0.4)});
    f.tube({.part = "neck", .bones = spine, .keys = neck, .k = 0.05});
    // a flat crown over a deep skull, cheeks, and the brow that hangs over the eye
    const double round = kind == "falcon" ? 1 : 0;
    f.ball({.part = "head", .bone = "Head", .at = h(0, 0.026 + 0.006 * round, 0.03), .r = {0.064 * hs, (0.054 + 0.006 * round) * hs, (0.082 - 0.006 * round) * hs}, .k = 0.035 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0, 0.012, 0.084), .r = {0.038 * hs, 0.042 * hs, 0.042 * hs}, .k = 0.03 * hs});
    f.both([&] { f.ball({.part = "head", .bone = "Head", .at = h(0.032, 0.0, 0.04), .r = {0.034 * hs, 0.032 * hs, 0.05 * hs}, .k = 0.03 * hs}); });
    f.both([&] { f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.034, 0.056, 0.108), max(0.003, 0.0085 * hs * br)}, {h(0.056, 0.066, 0.078), max(0.003, 0.0125 * hs * br)}, {h(0.058, 0.06, 0.03), max(0.003, 0.008 * hs * br)}}, .k = 0.013 * hs}); });
  }
  legs(k, {.thigh = {0.085 * (0.5 + 0.5 * w), 0.105}, .drum = V2{0.052, 0.06}, .shank = kind == "falcon" ? 0.0175 : kind == "runner" ? 0.0165 : 0.0215, .toe = 0.0185 * (0.45 + 0.55 * k.b("talons")) * (kind == "falcon" ? 0.86 : kind == "runner" ? 0.8 : 1), .boots = 0});
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.1, 0)[1], 1.7);
}

void paint(Spot& p, const Cs& c, const Traits& t) {
  const Barb* b = barb(p);
  if (p.part == "shank" || p.part == "toe") {
    if (p.on.empty() && !(t.options["feet"] == "feathered" && p.part == "shank")) return scales(p, c["legs"], c["scale"], 0.02);
    if (!b) return void(p.set(c["legging"]).tone(0.85));
  }
  if (b) return plume(p, *b, c, t);
  if (p.on == "lid" || p.part == "head" || p.part == "brow") return face(p, c, t);
  if (p.part == "neck") {
    if (t.options["head"] == "bare") face(p, c, t);
    else collarOf(p, c).tone(0.9);
    return;
  }
  p.set(p.part == "thigh" ? c["legging"] : lying(t, p.y, p.z)[0] < -0.012 ? c["breast"] : c["coat"]).tone(0.85);
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), fl = k.b("fluff"), wl = k.b("wings"), tl = k.b("tail");
  const auto h = k.local("Head", hs);
  const TrunkFrame T = trunk(k);
  const Str kind = k.opt("build");
  const V3 tip = birdOf(k.skel).beak, eye = k.j("LeftEye"), head = h(0, 0, 0);
  const bool bare = k.opt("head") == "bare", falcon = kind == "falcon", vult = kind == "vulture";
  k.eye({.at = eye, .r = (vult ? 0.0165 : falcon ? 0.0215 : 0.0205) * hs, .dir = {1, 0.02, 0.72}, .iris = falcon ? 0.94 : 0.88, .pupil = falcon ? 0.6 : 0.4, .lid = vult ? 22.0 : 20.0, .slant = vult ? -6.0 : -16.0, .rim = 0.32});
  const V3 at = vult ? h(0, 0.0, 0.145) : h(0, 0.004, 0.108);
  const double bl = tip[2] - at[2];
  hooked(k, {.at = at, .len = bl, .wide = (vult ? 0.027 : 0.0285) * hs, .high = (vult ? 0.036 : falcon ? 0.034 : 0.041) * hs, .low = 0.019 * hs, .hook = (at[1] - tip[1]) / bl, .arch = vult ? 1.05 : 1.15, .cere = vult ? 0.4 : 0.3, .tip = falcon ? 0.55 : 0.66, .gape = (vult ? 0.035 : falcon ? 0.024 : 0.044) * hs});
  // the coat in its rows
  plumage(k, {
    .line = {T(0, 0, 0.3), T(0, -0.01, 0.2), T(0, -0.02, 0.05), T(0, -0.01, -0.09), T(0, 0, -0.17), k.j("Tail1")}, .gap = 0.05, .len = 0.105, .wide = 0.036, .rise = 0.13,
    .where = [&](const PlumageAt& q) { return q.part == "head" || q.part == "brow" || (bare && q.part == "neck") ? 0.0 : lerp(0.85, 1.05, q.s); },
  });
  if (!bare) {
    Pts line{h(0, 0.002, 0.024), h(0, 0.0, -0.01)};
    const List<Str>& necks = k.skel.roles.neck;
    for (int i = int(necks.size()) - 1; i >= 0; i--) line.push_back(v3(k.j(necks[i])));
    line.push_back(v3(T(0, 0.02, 0.21)));
    const double chin = h(0, -0.02, 0)[1];
    plumage(k, {
      .line = line, .gap = 0.0285, .len = 0.115, .wide = 0.0165, .kind = "hackle", .tip = 0.65, .rise = 0.09,
      .where = [&](const PlumageAt& q) { return q.part == "brow" || (q.part == "head" && (q.n.z > 0.1 || q.s < 0.12) && q.p.y > chin) ? 0.0 : (0.6 + 0.55 * q.s) * (q.n.z > 0.4 ? 1 - 0.3 * q.s : 1); },
      .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.4, -1, -0.5 - 0.5 * q.y); },
      .fine = 4, .lift = 0.008,
    });
    // short ones over the back of the head, that lie smooth up to the eye
    tufts(k, "head", [&](const ShagAt& q) {
      const double z = (q.z - head[2]) / hs, y = (q.y - head[1]) / hs;
      return (q.part == "head" || q.part == "neck") && z < 0.05 && y > (falcon ? 0.014 : -0.03) && hypot(q.z - eye[2], q.y - eye[1]) > 0.045 * hs ? lerp(1, 0.6, clamp(z / 0.05, 0, 1)) : 0.0;
    }, {.gap = 0.0215, .len = 0.05, .wide = 0.0145, .tip = 0.45, .rise = 0.1, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.1, -0.35 - 0.5 * max(0.0, -q.y), -1); }});
  }
  // trousers
  tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" ? (q.s > 0.88 ? 0.8 : 1.05) : 0.0; }, {.gap = 0.034, .len = 0.115 * fl, .wide = 0.026, .rise = 0.2, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.2, -1, -0.32); }});
  if (k.opt("feet") == "feathered") tufts(k, "fluff", [](const ShagAt& q) { return q.part == "shank" && q.y > 0.045 ? 1.0 : 0.0; }, {.gap = 0.0165, .len = 0.052, .wide = 0.0135, .rise = 0.22, .way = [](const Vec3&, const Vec3& q) { return Pt(q.x * 0.3, -1, -0.12); }});
  const Str shape = k.opt("wing");
  const bool fingers = shape == "fingers", pointed = shape == "pointed";
  Five long_ = fingers ? Five{0.35, 0.42, 0.42, 0.5, 0.45} : pointed ? Five{0.25, 0.27, 0.31, 0.45, 0.5} : Five{0.33, 0.4, 0.4, 0.42, 0.32};
  for (double& l : long_) l = l * wl * (vult ? 1.08 : 1);
  wing(k, {.primaries = 10, .secondaries = vult ? 15 : 12, .long_ = long_, .wide = pointed ? 0.031 : 0.0365, .tip = pointed ? 0.7 : 0.3, .notch = fingers ? Opt<double>(0.48) : shape == "round" ? Opt<double>(0.66) : std::nullopt, .coverts = 3, .thick = 0.022, .camber = 0.07, .off = 0.012});
  underwing(k, 1.45);
  const Str tk = k.opt("tail");
  const double tw = 0.34 * tl;
  const auto len = [&](double m) { return tk == "wedge" ? tw * (1.06 - 0.38 * m) : tk == "fork" ? tw * (0.92 + 0.62 * m * m) : tk == "streamers" ? tw * (0.9 - 0.1 * m) : tw * (1 - 0.08 * m * m); };
  tailFan(k, {.n = 12, .len = len, .wide = 0.034, .open = tk == "fork" ? 15.0 : 17.0, .tent = 8, .tip = 0.05, .coverts = 2, .fine = 2});
  claws(k, 0.058 * k.b("talons") * (falcon ? 0.8 : kind == "runner" ? 0.45 : vult ? 0.6 : 1), 0.0115 * (falcon ? 0.8 : 1), 1);
  topknot(k, h, hs);
  if (k.opt("ruff") == "collar") collar(k);
  if (tk == "streamers") streamers(k, tl);
  places(k);
}

Rec<BreedDef> breeds() {
  return {
    {"golden", {.label = "Golden eagle", .about = "The queen of the mountains, with a mane of gold and trousers down to her toes.", .options = {{"feet", "feathered"}, {"bands", "broad"}}, .pattern = "edged", .colors = {{"edge", "#80573a"}, {"tail", "#6b5644"}}}},
    {"seaeagle", {.label = "White-headed sea eagle", .about = "A white head, a white tail, and a beak like a hatchet. It lives on fish, and on whoever has caught one.", .size = 1.08, .body = {{"beak", 1.18}, {"head", 1.1}, {"bulk", 1.08}, {"talons", 1.1}, {"tail", 0.92}}, .options = {{"tail", "wedge"}}, .pattern = "edged",
      .colors = {{"coat", "#46332a"}, {"breast", "#49352b"}, {"legging", "#46332a"}, {"head", "#f4efe2"}, {"nape", "#f4efe2"}, {"throat", "#f4efe2"}, {"edge", "#6d5341"}, {"wing", "#2f241e"}, {"window", "#8d7863"}, {"lining", "#75593f"}, {"tail", "#f3eee1"}, {"tailTip", "#f3eee1"}, {"eyes", "#efd25a"}, {"cere", "#f0b92e"}, {"beak", "#f0b92e"}, {"beakTip", "#e2a21f"}, {"legs", "#f0b92e"}}}},
    {"harpy", {.label = "Harpy", .about = "She of the treetops: two horns of feathers that rise when something displeases her, and talons as long as a bear's claws.", .size = 1.12, .body = {{"wings", 0.88}, {"tail", 1.3}, {"talons", 1.35}, {"bulk", 1.1}, {"legs", 1.08}, {"head", 1.12}, {"beak", 0.95}, {"fluff", 0.8}}, .options = {{"crest", "horns"}, {"wing", "round"}, {"bands", "broad"}}, .pattern = "banded",
      .colors = {{"coat", "#3c4047"}, {"breast", "#f0ece2"}, {"legging", "#efeae0"}, {"head", "#a4a7aa"}, {"nape", "#a4a7aa"}, {"throat", "#a4a7aa"}, {"edge", "#6a6f78"}, {"wing", "#2b2e35"}, {"window", "#b9b6ae"}, {"lining", "#e2ddd2"}, {"tail", "#a9a69e"}, {"bar", "#23252b"}, {"tailTip", "#d8d4ca"}, {"dark", "#26282e"}, {"ruff", "#2b2e35"}, {"crest", "#4a4d54"}, {"eyes", "#c9b37a"}, {"cere", "#4d5157"}, {"beak", "#3b3e44"}, {"beakTip", "#1d1e22"}, {"legs", "#e6bb45"}, {"claws", "#17161a"}}}},
    {"falcon", {.label = "Falcon", .about = "The fastest thing alive, in a slate-blue coat with a black moustache.", .size = 0.58, .body = {{"head", 1.08}, {"beak", 0.86}, {"stance", 6}, {"wings", 1.06}, {"bulk", 1.05}}, .options = {{"build", "falcon"}, {"wing", "pointed"}, {"mask", "moustache"}, {"bands", "fine"}}, .pattern = "barred",
      .colors = {{"coat", "#5b6a7c"}, {"breast", "#f1e6d2"}, {"legging", "#f1e6d2"}, {"head", "#f3e9d7"}, {"nape", "#3b4553"}, {"throat", "#f4ebda"}, {"edge", "#8494a5"}, {"wing", "#3f4a58"}, {"window", "#7f8a94"}, {"lining", "#e6dcc8"}, {"tail", "#8b98a5"}, {"bar", "#36404d"}, {"tailTip", "#e9e0cf"}, {"dark", "#3b3f49"}, {"mask", "#2f3743"}, {"eyes", "#3a2318"}, {"cere", "#f0c238"}, {"beak", "#66727f"}, {"beakTip", "#22262c"}, {"legs", "#f0c238"}}, .manner = {.tempo = 1.15}}},
    {"hawk", {.label = "Hawk", .about = "Short wings, a long tail and a wild orange eye: made for a chase between the trees.", .size = 0.62, .body = {{"wings", 0.82}, {"tail", 1.42}, {"legs", 1.2}, {"bulk", 0.86}, {"head", 1.0}, {"beak", 0.72}, {"fluff", 0.62}, {"brow", 1.2}, {"talons", 0.92}}, .options = {{"wing", "round"}, {"mask", "brow"}, {"bands", "broad"}}, .pattern = "barred",
      .colors = {{"coat", "#6d737c"}, {"breast", "#efe9dd"}, {"legging", "#efe9dd"}, {"head", "#575d67"}, {"nape", "#5f656f"}, {"throat", "#ece5d8"}, {"edge", "#8b9199"}, {"wing", "#4d535c"}, {"window", "#a5a49d"}, {"lining", "#e3ddd0"}, {"tail", "#8d9198"}, {"bar", "#3a3e46"}, {"tailTip", "#e6e2d8"}, {"dark", "#6b625a"}, {"mask", "#33373f"}, {"eyes", "#e8641e"}, {"cere", "#dcc648"}, {"beak", "#4a4f57"}, {"beakTip", "#212327"}, {"legs", "#ecc63c"}}, .manner = {.tempo = 1.15}}},
    {"osprey", {.label = "Osprey", .about = "The fisherman: white below, a dark stripe through a yellow eye, and rough grey feet that no fish slips out of.", .size = 0.72, .body = {{"wings", 1.18}, {"bulk", 0.88}, {"head", 0.98}, {"tail", 0.86}, {"legs", 1.08}, {"fluff", 0.55}, {"brow", 0.5}, {"beak", 0.92}}, .options = {{"mask", "stripe"}, {"crest", "nape"}, {"bands", "fine"}}, .pattern = "necklace",
      .colors = {{"coat", "#54402f"}, {"breast", "#f5f0e4"}, {"legging", "#f5f0e4"}, {"head", "#f6f1e6"}, {"nape", "#e9dfcc"}, {"throat", "#f6f1e6"}, {"edge", "#8a7058"}, {"wing", "#3e3026"}, {"window", "#c9bca6"}, {"lining", "#efe8d9"}, {"tail", "#8a7763"}, {"bar", "#4b3a2d"}, {"tailTip", "#d9cdb8"}, {"dark", "#6b4c33"}, {"mask", "#3f2d21"}, {"crest", "#d8c6a8"}, {"eyes", "#f1cf3d"}, {"cere", "#6f7c86"}, {"beak", "#3a3d42"}, {"beakTip", "#1c1d20"}, {"legs", "#b7bfb4"}, {"scale", "#7a8478"}, {"claws", "#19181a"}}}},
    {"kite", {.label = "Red kite", .about = "Long, light and rusty, with a forked tail that never stops steering.", .size = 0.72, .body = {{"wings", 1.14}, {"tail", 1.5}, {"bulk", 0.78}, {"head", 0.88}, {"legs", 0.86}, {"beak", 0.8}, {"talons", 0.8}, {"fluff", 0.8}}, .options = {{"tail", "fork"}}, .pattern = "streaked",
      .colors = {{"coat", "#6b3f28"}, {"breast", "#a8542c"}, {"legging", "#b9683a"}, {"head", "#d6cfc3"}, {"nape", "#c9b8a2"}, {"throat", "#dcd5c9"}, {"edge", "#c08a57"}, {"wing", "#2b2320"}, {"window", "#f4eee2"}, {"lining", "#b96a3e"}, {"tail", "#c0622f"}, {"tailTip", "#8e4522"}, {"dark", "#3a241a"}, {"eyes", "#eddc9a"}, {"cere", "#edc23b"}, {"beak", "#5a5147"}, {"beakTip", "#25211e"}, {"legs", "#edc23b"}}}},
    {"vulture", {.label = "Vulture", .about = "A bald head on a long neck, a collar of down and all the time in the world.", .size = 1.18, .body = {{"fluff", 0.9}, {"talons", 0.9}}, .options = {{"build", "vulture"}, {"head", "bare"}, {"ruff", "collar"}}, .pattern = "edged",
      .colors = {{"coat", "#a47c52"}, {"breast", "#b48c62"}, {"legging", "#a67e55"}, {"edge", "#cda97c"}, {"wing", "#3a2e26"}, {"window", "#7d6a58"}, {"lining", "#dcbb90"}, {"tail", "#33291f"}, {"tailTip", "#33291f"}, {"ruff", "#f0e6d0"}, {"skin", "#c9b8b0"}, {"light", "#efe9dd"}, {"eyes", "#c59244"}, {"cere", "#6d7178"}, {"beak", "#8d8a7a"}, {"beakTip", "#3e3c38"}, {"legs", "#8f8f88"}, {"scale", "#5c5c57"}}, .manner = {.neck = -6}}},
    {"condor", {.label = "Condor", .about = "The widest wings on land, black as a priest, with a white fur collar and a comb.", .size = 1.36, .body = {{"neck", 0.78}, {"wings", 1.16}, {"bulk", 1.12}, {"talons", 0.8}, {"tail", 1.05}, {"head", 1.06}}, .options = {{"build", "vulture"}, {"head", "bare"}, {"ruff", "collar"}, {"crest", "comb"}, {"patch", "secondaries"}},
      .colors = {{"coat", "#26262b"}, {"breast", "#29292e"}, {"legging", "#26262b"}, {"edge", "#4a4a52"}, {"wing", "#1d1d22"}, {"window", "#5a5a64"}, {"lining", "#ece8dd"}, {"tail", "#1f1f24"}, {"tailTip", "#1f1f24"}, {"ruff", "#f6f3ea"}, {"skin", "#c08078"}, {"light", "#ece9e0"}, {"eyes", "#a8622c"}, {"cere", "#5a4a48"}, {"beak", "#e6dcc2"}, {"beakTip", "#cfc09c"}, {"legs", "#6b6664"}, {"scale", "#3c3937"}}}},
    {"secretary", {.label = "Secretary bird", .about = "An eagle that would rather walk: long legs, black breeches, and quills behind its ears. Snakes do not like it.", .size = 1.5, .body = {{"fluff", 0.7}, {"talons", 1}}, .options = {{"build", "runner"}, {"crest", "plumes"}, {"tail", "streamers"}, {"mask", "face"}},
      .colors = {{"coat", "#a9adb1"}, {"breast", "#d5d3cd"}, {"legging", "#26262b"}, {"head", "#c9cacb"}, {"nape", "#b9bcbf"}, {"throat", "#dcdad4"}, {"edge", "#cfd1d2"}, {"wing", "#26262b"}, {"window", "#3a3a40"}, {"lining", "#dedbd3"}, {"tail", "#b0b3b6"}, {"tailTip", "#25252a"}, {"crest", "#25252a"}, {"skin", "#ea7a2c"}, {"eyes", "#6b4420"}, {"cere", "#c7b8a4"}, {"beak", "#8e959b"}, {"beakTip", "#4b5157"}, {"legs", "#dba79a"}, {"scale", "#a8695c"}}}},
  };
}

SpeciesDef species() {
  Rec<ChannelLook> channels = BIRD_CHANNELS();
  channels["cere"] = {"skin", "cere"};
  channels["comb"] = {"skin", "skin"};
  return {
    .id = "eagle",
    .label = "Eagle",
    .about = "The birds of prey: eagle, falcon, hawk, kite and vulture.",
    .group = "air",
    .plan = "bird",
    .scale = 0.78,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.6}},
      {"bulk", {"Bulk", 0.7, 1.35}},
      {"neck", {"Neck", 0.6, 1.5}},
      {"head", {"Head", 0.8, 1.5}},
      {"beak", {"Beak", 0.6, 1.5}},
      {"brow", {"Brow", 0, 1.8}},
      {"stance", {"Stance", -20, 25, 0}},
      {"wings", {"Wings", 0.7, 1.35}},
      {"tail", {"Tail", 0.5, 1.6}},
      {"talons", {"Talons", 0.6, 1.5}},
      {"fluff", {"Trousers", 0.3, 1.6}},
    },
    .options = {
      {"build", {"Build", {"eagle", "falcon", "vulture", "runner"}}},
      {"head", {"Head", {"feathered", "bare"}}},
      {"crest", {"Crest", {"none", "horns", "comb", "plumes", "nape"}}},
      {"ruff", {"Ruff", {"none", "collar"}}},
      {"wing", {"Wings", {"fingers", "pointed", "round"}}},
      {"tail", {"Tail", {"fan", "wedge", "fork", "streamers"}}},
      {"feet", {"Legs", {"bare", "feathered"}}},
      {"mask", {"Face", {"plain", "stripe", "moustache", "brow", "face"}}},
      {"bands", {"Bars", {"none", "fine", "broad"}}},
      {"patch", {"White in the wing", {"none", "secondaries", "shoulder"}}},
    },
    .patterns = {"plain", "edged", "barred", "streaked", "banded", "necklace"},
    .colors = {
      {"coat", "#4c3323"}, {"breast", "#54382a"}, {"legging", "#5b3e2a"}, {"head", "#7a5230"}, {"nape", "#b27a3c"}, {"throat", "#63412a"}, {"edge", "#d9a55c"}, {"wing", "#33251c"}, {"window", "#a3886a"}, {"lining", "#8d6847"}, {"tail", "#4a3526"}, {"bar", "#2a1e17"}, {"tailTip", "#2a1e17"}, {"dark", "#2a1d16"}, {"light", "#efe7d6"}, {"mask", "#2e211b"}, {"crest", "#3a3230"}, {"ruff", "#f0ead9"}, {"skin", "#d8a49a"},
      {"eyes", "#d98a24"}, {"cere", "#e8b62f"}, {"beak", "#5b5f66"}, {"beakTip", "#26262a"}, {"mouth", "#a8504c"}, {"legs", "#e8b62f"}, {"scale", "#a97a1d"}, {"claws", "#1f1c1c"},
    },
    .breeds = breeds(),
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.06 ? 2.4 : y < 0.2 ? 1.4 : 1.0; },
    .manner = {.tail = 0},
    .gaits = {{"walk", {.time = 1.35, .stride = 1.05, .down = 0.64, .lift = 0.26, .curl = 42, .tip = 22}}, {"trot", {.time = 0.8, .stride = 1.9, .lift = 0.32}}, {"bound", {.time = 0.7, .stride = 1.9, .lift = 0.34}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals::eagle

namespace fx {
void bring_animals_species_eagle() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::eagle::species());
}
}  // namespace fx
