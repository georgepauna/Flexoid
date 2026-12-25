#include "../../core/prims.h"
#include "../birds.h"
#include "../clips/bird.h"
#include "../paint.h"

namespace fx::animals {

namespace {

using namespace birds;
using namespace bird_clips;
using A = ClipContext;
using RGBs = Rec<RGB>;

/** A laying hen as she stands, 1 unit from the ground to her comb. */
const BirdJoints& HEN() {
  static const BirdJoints q{
    .body = {0.485, -0.01}, .hips = {0.485, -0.12}, .chest = {0.485, 0.1},
    .neck = {{0.6, 0.155}, {0.675, 0.195}, {0.74, 0.21}}, .head = {0.8, 0.22}, .jaw = {0.797, 0.262}, .beak = {0.788, 0.378},
    .eye = {0.0385, 0.826, 0.27},
    .tail = {{0.58, -0.265}, {0.675, -0.345}, {0.77, -0.41}, {0.85, -0.47}},
    .leg = {.x = 0.08, .foot = 0.085, .hip = {0.44, -0.03}, .knee = {0.325, 0.055}, .hock = {0.195, -0.055}, .ball = {0.022, 0.012}},
    .wing = {.x = {0.09, 0.14, 0.138, 0.15}, .shoulder = {0.59, 0.105}, .elbow = {0.55, -0.11}, .wrist = {0.455, 0.1}, .tip = {0.41, -0.03}, .lie = Five{-92, -87, -80, -78, -76}},
  };
  return q;
}
/** A chick a few days old: a head on a ball. */
const BirdJoints& CHICK() {
  static const BirdJoints q{
    .body = {0.4, -0.02}, .hips = {0.4, -0.11}, .chest = {0.42, 0.06},
    .neck = {{0.52, 0.06}, {0.58, 0.075}}, .head = {0.64, 0.085}, .jaw = {0.632, 0.18}, .beak = {0.624, 0.335},
    .eye = {0.094, 0.702, 0.185},
    .tail = {{0.44, -0.25}, {0.48, -0.32}},
    .leg = {.x = 0.09, .foot = 0.1, .hip = {0.34, -0.03}, .knee = {0.25, 0.03}, .hock = {0.15, -0.05}, .ball = {0.024, 0.02}},
    .toes = {{"In", {0.1, -36}}, {"Mid", {0.13, -2}}, {"Out", {0.105, 34}}, {"Back", {0.055, 168}}},
    .wing = {.x = {0.14, 0.185, 0.185, 0.175}, .shoulder = {0.5, 0.06}, .elbow = {0.47, -0.07}, .wrist = {0.41, 0.05}, .tip = {0.38, -0.04}, .lie = Five{-86, -80, -72, -70, -68}},
  };
  return q;
}
bool chick(const Traits& t) { return t.options["age"] == "chick"; }
double headOf(const Traits& t) { return (chick(t) ? 1 : 1.14) * t.body["head"] * (1 + 0.2 * t.toon); }
/** Its joints in its own proportions. */
const BirdJoints& jointsOf(const Traits& t) {
  return t.kept.get<BirdJoints>([&] {
    const auto& b = t.body;
    return shapedBird(chick(t) ? CHICK() : HEN(), {.legs = b["legs"], .neck = b["neck"], .tail = b["tail"], .wing = b["wings"], .toes = 0.6 + 0.4 * b["legs"], .head = headOf(t), .wide = 0.55 + 0.45 * b["bulk"], .stance = b["stance"]});
  });
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
bool cock(const A& a) { return a.options["tail"] == "sickles"; }
bool babe(const A& a) { return a.options["age"] == "chick"; }
double level(const A& a) { return orElse(a.manner.head, 0.0); }
/** One cluck at `t` = 0: the head jerked up and ahead, the beak open for a blink of an eye, the throat behind it. */
double buk(double t, double far = 0.12) { return hold(t, -0.06, 0, far * 0.5, far * 0.5 + 0.12); }

/** A crow, 3.2 seconds from its `t` = 0: two claps of the wings, up on his toes, all of the neck in it, and a bow at the end. */
void crow(APose& p, double t, const A& a) {
  const double low = hold(t, 0, 0.25, 0.3, 0.5), flap = hold(t, 0.2, 0.36, 0.86, 1.06), sing = keys(t, {{0.85, 0}, {1.12, 1}, {2.2, 1}, {2.5, 0}}), arch = keys(t, {{1.1, 0}, {1.5, 1}, {2.2, 1}, {2.5, 0}}), end = hold(t, 2.2, 2.42, 2.5, 2.9);
  p.y += -0.13 * low + 0.1 * sing;
  p.up += -7 * low + 15 * flap * 0.6 + 19 * sing - 7 * end;
  p.leg("*", {.tip = 20 * sing + 14 * flap});
  // up, then over ahead as the voice breaks on the last of it
  const Vec3 N = headAt(p, {.up = 0.32 * sing + 0.1 * flap - 0.18 * low - 0.2 * end, .ahead = -0.16 * sing + 0.24 * arch + 0.16 * low + 0.2 * end}).add(Vec3(0, p.y * a.L * 0.8, 0));
  neckTo(p, a.L, N, {.up = level(a) + 34 * sing - 12 * arch - 6 * end, .tilt = 1.5 * sing * wave(t * 9), .arch = 0});
  p.jaw(34 * keys(t, {{0.98, 0}, {1.1, 0.7}, {1.3, 0.55}, {1.5, 1}, {2.1, 0.9}, {2.3, 0}}) + 3 * sing * wave(t * 13));
  Wings f = beat(max(0, t - 0.3) * 3.4, {.up = 34, .down = 26, .fold = 0.6}, 1, 82);
  const Wings s = settle(p, t - 2.45);
  f.raise = f.raise * flap + 9 * sing * (1 - flap) + s.raise;
  f.spread = 0.72 * flap + s.spread;
  f.bend = f.bend * flap;
  wings(p, a, f);
  p.tail({.up = 10 * sing - 14 * flap - 8 * end});
  fan(p, 12 * sing);
  p.breathe(t * 1.2, sing * 1.5);
  p.blink(max(0.85 * arch, blinks(t, 2.6)));
}
/** A hen's cackle: three small ones, and the big one that the yard is to hear. */
void cackle(APose& p, double t, const A& a) {
  const double small = buk(t - 0.3) + buk(t - 0.62) + buk(t - 0.9) + 0.7 * buk(t - 2.05), big = hold(t, 1.08, 1.24, 1.62, 1.86), up = hold(t, 0.1, 0.4, 1.7, 2.3);
  p.up += 4 * up + 5 * big;
  p.leg("*", {.tip = 9 * big});
  p.y += 0.05 * big;
  neckTo(p, a.L, headAt(p, {.up = 0.1 * up + 0.1 * small + 0.2 * big, .ahead = 0.05 * up + 0.13 * small + 0.02 * big}).add(Vec3(0, p.y * a.L * 0.7, 0)), {.up = level(a) + 5 * small + 26 * big, .left = darts(t, {{0, 0}, {0.2, 9}, {0.75, -7}, {1.9, 14}, {2.4, 0}})});
  p.jaw(17 * small + 30 * big + 3 * big * wave(t * 11));
  p.tail({.up = 7 * small + 9 * big});
  wings(p, a, {.spread = 0.07 * big, .raise = 5 * small + 15 * big});
  p.blink(max(0.5 * big, blinks(t, 0.76, 2.2)));
}
/** Peep, peep, peep: all of it is in it. */
void peep(APose& p, double t, const A& a) {
  double n = 0;
  for (const double b : {0.3, 0.72, 1.14, 1.75, 2.12}) n = n + hold(t, b - 0.08, b, b + 0.1, b + 0.22);
  p.up += 9 * n;
  p.y += 0.05 * n;
  neckTo(p, a.L, headAt(p, {.up = 0.05 + 0.16 * n, .ahead = 0.05 * n}), {.up = 15 * n, .left = darts(t, {{0, 0}, {0.55, 18}, {1.5, -20}, {2.4, 0}})});
  p.jaw(27 * n);
  wings(p, a, {.spread = 0.3 * n, .raise = 26 * n});
  p.blink(0.35 * n);
}
/** A foot put forward and raked back through the litter, from `t` = 0 to 0.62; the weight has to be on the other one. */
void rake(APose& p, char id, double t, double much = 1) {
  const double on = hold(t, 0, 0.12, 0.46, 0.62), ahead = keys(t, {{0, 0}, {0.17, 0.4}, {0.38, -0.5}, {0.44, -0.52}, {0.62, 0}}), up = keys(t, {{0, 0}, {0.09, 0.26}, {0.18, 0.07}, {0.33, 0.06}, {0.42, 0.3}, {0.52, 0.2}, {0.62, 0}});
  p.leg(Str(1, id), {.up = up * much, .ahead = ahead * much, .flat = 1 - 0.9 * on, .curl = keys(t, {{0, 0}, {0.1, 25}, {0.2, -26}, {0.3, 6}, {0.42, 58}, {0.62, 0}})});
  toes(p, {.grip = keys(t, {{0, 0}, {0.1, 20}, {0.2, -8}, {0.32, 14}, {0.42, 24}, {0.62, 0}})}, id);
}

/** A foot, and how much later than the other it has its turn. */
struct Foot { char id; double d; };

OwnClips clips() {
  OwnClips all = alive(OwnClips{
    {"Call", clipOf("Call", "voice", 3.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      (babe(a) ? peep : cock(a) ? crow : cackle)(p, t, a);
    }, {.into = "Idle", .marks = {{"call", 1.12}}})},
    {"Crow", clipOf("Crow", "voice", 3.2, false, [](APose& p, double t, double, const A& a) { carried(p, a), crow(p, t, a); }, {.into = "Idle", .marks = {{"call", 1.12}}})},
    {"Cluck", clipOf("Cluck to herself", "voice", 4.8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double n = buk(t - 0.5) + 0.7 * buk(t - 0.8) + buk(t - 1.9) + 0.8 * buk(t - 2.15) + 0.6 * buk(t - 2.4) + 1.2 * buk(t - 3.7, 0.3);
      const double left = darts(t, {{0, 0}, {0.4, 14}, {1.1, 24}, {1.8, -12}, {2.7, -28}, {3.6, 6}, {4.5, 0}}), tilt = darts(t, {{0, 0}, {1.1, 14}, {1.8, 0}, {2.7, -16}, {3.6, 0}});
      over(p, a, -0.5 * wave(u));
      p.breathe(u * 2, 0.8);
      neckTo(p, a.L, headAt(p, {.up = 0.03 + 0.05 * n, .ahead = 0.11 * n, .left = left * 0.0025}), {.up = level(a) + 5 * n, .left = left, .tilt = tilt});
      p.jaw(12 * n);
      p.tail({.up = 3.5 * n, .left = -left * 0.1});
      p.blink(blinks(t, 0.42, 1.82, 2.72, 4.5));
    })},
    {"ScratchGround", clipOf("Scratch for a worm", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // left, left, right; a step back to see what has come up, with one eye and then with the other
      const double l = max(hold(t, 0.1, 0.3, 1.3, 1.5), 0), r = hold(t, 1.4, 1.6, 2.05, 2.25), back = hold(t, 2.3, 2.6, 4.1, 4.7), look = hold(t, 2.45, 2.75, 4.2, 4.7), work = max(l, r), jab = buk(t - 3.3, 0.06) + buk(t - 3.62, 0.06) + buk(t - 3.9, 0.06);
      over(p, a, -0.95 * l + 0.95 * r);
      rake(p, 'L', t - 0.3);
      rake(p, 'L', t - 0.86, t > 0.86 ? 1 : 0);
      rake(p, 'R', t - 1.6);
      p.z -= 0.3 * back;
      for (const auto& [id, d] : {Foot{'L', 0}, Foot{'R', 0.16}}) {
        const double o = hold(t, 2.3 + d, 2.46 + d, 4.3 + d, 4.46 + d), s = hold(t, 2.3 + d, 2.38 + d, 2.38 + d, 2.46 + d) + hold(t, 4.3 + d, 4.38 + d, 4.38 + d, 4.46 + d);
        p.shift(Str(1, id), {.up = 0.16 * s, .ahead = -0.3 * o});
      }
      p.up -= 9 * work;
      p.y -= 0.05 * work;
      p.tail({.up = 6 * work + 8 * look, .left = 6 * (l - r)});
      // (while the feet work the head is up and somewhere else)
      const double g = darts(t, {{0, 0}, {0.4, 12}, {1, -10}, {1.7, 14}, {2.4, 0}}), jabs = clamp(jab, 0, 1);
      neckTo(p, a.L, headAt(p, {.up = -0.12 * work, .ahead = 0.2 * work}).add(Vec3(0, 0, -p.z * a.L * 0.2 * back)), {.up = level(a) - 8 * work, .left = g}, 1 - look);
      if (look > 0) beakTo(p, a.L, look, 0.24 - 0.22 * jabs, 56, {.look = darts(t, {{0, 0}, {2.7, 34}, {3.05, -30}, {3.25, 0}}) * (1 - jabs)});
      p.jaw(14 * (buk(t - 3.24, 0.04) + buk(t - 3.56, 0.04) + buk(t - 3.84, 0.04)) + (4 + 4 * wave(t * 6)) * hold(t, 4.2, 4.3, 4.6, 4.8));
      wings(p, a, {.raise = 5 * work});
      p.breathe(u * 3, 0.6);
      p.blink(blinks(t, 0.42, 1.72, 2.72, 3.3, 4.4));
    }, {.marks = {{"rake", 0.5}, {"rake2", 1.06}, {"rake3", 1.8}}})},
    {"LayEgg", clipOf("Lay an egg", "tricks", 6.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // down over the place, three times hard work, up with a start, a look at it, and then everybody is told
      const double down = keys(t, {{0, 0}, {0.8, 1}, {3, 1}, {3.45, 0}}), push = hold(t, 1, 1.2, 1.35, 1.6) + hold(t, 1.7, 1.9, 2.05, 2.25) + 1.3 * hold(t, 2.35, 2.6, 2.95, 3.12), peek = hold(t, 3.55, 3.9, 4.3, 4.7), tell = t - 4.5;
      p.lie = 0.84 * down;
      p.up += (12 + 5 * push) * down;
      p.leg("*", {.out = 0.1 * down, .lay = 0.6 * down, .splay = 8 * down});
      if (tell > 0 && !cock(a)) cackle(p, tell, a);
      else if (peek <= 0) neckTo(p, a.L, headAt(p, {.up = 0.02 * down - 0.14 * push, .ahead = 0.05 * down}), {.up = level(a) + 6 * push, .left = darts(t, {{0, 0}, {0.5, 16}, {0.95, 0}})});
      if (peek > 0) {
        p.up -= 20 * peek;
        neckTo(p, a.L, headAt(p, {.up = -1.35, .ahead = -0.1, .left = 0.55}), {.up = -58, .left = 118 * peek, .arch = 1}, peek);
      }
      p.jaw(9 * push);
      wings(p, a, {.spread = 0.1 * down, .raise = 17 * down + 7 * push});
      p.tail({.up = 22 * down - 9 * push + 5 * wave(t * 8) * push});
      fan(p, 12 * down);
      p.blink(max(clamp(push, 0, 1), blinks(t, 0.5, 3.4, 4.4)));
    }, {.into = "Idle", .marks = {{"egg", 3}}})},
    {"DustBath", clipOf("Bathe in the dust", "tricks", 5.2, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // over on its right side, a wing up, the legs kicking dust through its feathers, the neck rubbed along the ground
      const double kick = hold(t, 0.4, 0.6, 1.7, 1.9) + hold(t, 2.9, 3.1, 4.3, 4.5), n = wave(t * 5) * kick, rub = hold(t, 1.7, 2.1, 2.7, 3), shake = hold(t, 4.5, 4.6, 4.9, 5.1);
      brood(p, a, 1, 0);
      p.roll += 25 + 4 * n + 5 * shake * wave(t * 7.5);
      dangling(p, "L", 1, {84 + 16 * n, 50 + 18 * n, 88 - 34 * n, 112 - 34 * n}, 26);
      dangling(p, "R", 1, {88 - 6 * n, 38 - 10 * n, 86, 98}, -4);
      toes(p, {.grip = 14 + 14 * n}, 'L');
      p.y += 0.02 * abs(n);
      p.x += 0.02 * n;
      Vec3 h = headAt(p, {.up = lerp(-0.62, -1.05, rub), .ahead = lerp(0.3, 0.42, rub) + 0.12 * rub * wave(t * 2.5), .left = -0.42 - 0.12 * rub});
      neckTo(p, a.L, h.add(Vec3(0, p.y * a.L * 0.5, 0)), {.up = -8 - 10 * rub, .left = -14 + 8 * wave(u * 2), .tilt = lerp(-16, -58, rub)}, 1);
      wings(p, a, {.spread = 0.45 + 0.12 * n, .raise = 40 + 15 * n, .bend = 10 * n}, 'L');
      wings(p, a, {.spread = 0.12, .raise = 13 + 5 * n}, 'R');
      p.tail({.up = 4, .left = 9 * n});
      fan(p, 20 + 6 * n);
      p.breathe(u * 3, 1);
      p.blink(clamp(0.45 + 0.5 * rub + 0.5 * shake, 0, 1));
    })},
    {"Cockfight", clipOf("Fight like a cock", "fight", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // breast to breast, the necks down and up again together; then a leap, both spurs first; then he stands and dares him
      const double face = hold(t, 0, 0.35, 1.05, 1.3), w = hold(t, 1.05, 1.24, 1.28, 1.38), v = clamp((t - 1.36) / 0.58, 0, 1), rise = 4 * v * (1 - v) * 0.8, kick = hold(t, 1.42, 1.56, 1.66, 1.84), land = hold(t, 1.9, 2.02, 2.06, 2.4), on = keys(t, {{1.3, 0}, {1.95, 0.4}, {2.35, 0.4}, {2.9, 0}}), proud = hold(t, 2.1, 2.4, 2.6, 3), bob = wave(t * 1.9), much = babe(a) ? 0.55 : 0.8;
      p.y += -0.1 * face - 0.3 * w + rise * much - 0.2 * land;
      p.z += -0.1 * w + on * much * 1.25;
      p.up += -15 * face - 6 * w + 30 * kick + 6 * proud;
      p.leg("*", {.ahead = on * much * 1.25, .flat = 1 - hold(t, 1.34, 1.42, 1.78, 1.9)});
      for (const auto& [id, d] : {Foot{'L', 0}, Foot{'R', 0.06}}) {
        const double c = hold(t, 1.4 + d, 1.54 + d, 1.62 + d, 1.8 + d), s = hold(t, 2.4 + 2 * d, 2.52 + 2 * d, 2.52 + 2 * d, 2.64 + 2 * d);
        const Str leg(1, id);
        p.shift(leg, {.up = rise * much + 0.6 * c + 0.14 * s, .ahead = 0.55 * c});
        p.legs[leg].curl = -24 * c;
        toes(p, {.grip = -18 * c + 46 * hold(t, 1.58 + d, 1.68 + d, 1.72 + d, 1.86 + d)}, id);
      }
      const double k = hold(t, 1.1, 1.34, 1.88, 2.15), ruff = max(face, 0.6 * proud);
      Wings f = beat(max(0, t - 1.32) * 4.6, {.up = 54, .down = 40, .fold = 0.6}, 1, 92);
      f.raise = f.raise * k + 14 * ruff * (1 - k);
      f.spread = 0.95 * k + 0.08 * ruff;
      f.bend = f.bend * k;
      wings(p, a, f);
      fan(p, 30 * k + 14 * ruff);
      p.tail({.up = 8 * ruff - 10 * k});
      neckTo(p, a.L, headAt(p, {.up = face * (-0.5 + 0.34 * bob) - 0.1 * w + 0.12 * kick - 0.12 * land + 0.16 * proud, .ahead = 0.34 * face + 0.05 * w - 0.12 * kick}).add(Vec3(0, p.y * a.L * 0.7, p.z * a.L * 0.9)), {.up = level(a) + 6 * kick + 8 * proud, .tilt = 5 * bob * face});
      p.jaw(8 * face + 22 * hold(t, 1.4, 1.5, 1.75, 1.95));
      p.blink(blinks(t, 2.06));
    }, {.into = "Idle", .marks = {{"kick", 1.58}, {"land", 1.94}}})},
    {"Waltz", clipOf("Dance round a hen", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // one wing let down to the ground, its quills rattling on the foot, and quick little steps sideways round her
      const double n = 6, go = mod(u * n, 1);
      p.roll += 11;
      p.turn("Body", 0, 13 * wave(u));
      p.up -= 5;
      p.y -= 0.12 + 0.03 * abs(wave(u * n * 0.5));
      for (const auto& [id, o] : {Foot{'L', 0}, Foot{'R', 0.5}}) {
        const double v = mod(go + o, 1), lift = v < 0.45 ? sin((PI * v) / 0.45) : 0;
        p.leg(Str(1, id), {.out = 0.05 * cos(TAU * v) + 0.03, .up = 0.17 * lift, .ahead = 0.05 * cos(TAU * v), .curl = 24 * lift});
      }
      p.x += 0.03 * wave(u * n);
      wings(p, a, {.spread = 0.82, .raise = 24 + 3 * wave(t * 12.5), .sweep = -12, .fold = 0.2, .bend = -12, .pitch = -8}, 'R');
      wings(p, a, {.spread = 0.06, .raise = 7 + 2 * wave(t * 12.5)}, 'L');
      p.tail({.up = 6, .left = -12});
      fan(p, 22);
      neckTo(p, a.L, headAt(p, {.up = -0.16, .ahead = 0.14, .left = 0.2 * wave(u)}).add(Vec3(p.x * a.L, p.y * a.L * 0.5, 0)), {.up = level(a) - 10, .left = 20 + 8 * wave(u), .tilt = 9});
      p.jaw(5 + 4 * wave(t * 5));
      p.blink(blinks(t, 1.3));
    })},
  });
  // (a hen comes down from her roost with her wings going all the way: she has never soared, and water is for ducks)
  all["Soar"] = std::nullopt;
  all["Swim"] = std::nullopt;
  return all;
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A thing turned round the axis of the hat's place. */
Mat4 onHead(const Kit& k, double roll, const StandOptions& o) { return k.stand("hat", o).multiply(Mat4().makeRotationZ((roll * PI) / 180)); }
/** `n` points of something that goes round, by their angle. */
template <class F> List<Vec3> circle(int n, F at) { return filled(n, [&](int i) { return Vec3(at((double(i) / n) * TAU)); }); }

void jumper(Kit& k) {
  const Anchor& a = k.need("neck");
  const BirdInfo& info = birdOf(k.skel);
  const BirdJoints::Wing& q = info.joints.wing;
  // a place in the trunk's own frame, over the root bone and along the trunk
  const V3 body = k.j("Body");
  const double lean = (info.slope * PI) / 180, C = cos(lean), S = sin(lean);
  const auto T = [&](const Vec3& p) { return V2{(p.y - body[1]) * C - (p.z - body[2]) * S, (p.z - body[2]) * C + (p.y - body[1]) * S}; };
  double top = -INF, low = INF, front = -INF;
  for (const YZ& e : {q.shoulder, q.elbow, q.wrist, q.tip}) { const V2 w = T({0, e[0], e[1]}); top = max(top, w[0]), low = min(low, w[0]), front = max(front, w[1]); }
  const bool young = chick(k.traits);
  const double wl = k.b("wings"), knee = lerp(k.j("LeftShin")[1], k.j("LeftThigh")[1], young ? 0.15 : 0.28);
  const Vec3 neck = a.at.clone().addScaledVector(a.ahead, young ? -a.r * 0.35 : -a.r * 0.1);
  const double back = young ? -0.17 : -0.165, cy = (top + low) / 2 - 0.012, cz = front - (young ? 0.09 : 0.158) * (0.4 + 0.6 * wl), ry = (top - low) / 2 + (young ? 0.03 : 0.045), rz = front + 0.03 - cz;
  const auto hole = [&](const Vec3& p) { const V2 e = T(p); const double y = e[0], z = e[1], d = hypot((y - cy + 0.16 * (z - cz) * -1) / ry, (z - cz) / rz); return max((d - 1) * 0.06, 0.05 - abs(p.x)); };
  const auto inside = [&](const Vec3& p, std::string_view part) {
    if (part == "head" || part == "shank" || part == "toe") return -0.02;
    return min(-p.clone().sub(neck).dot(a.ahead), T(p)[1] - back, part == "thigh" ? p.y - knee : hole(p));
  };
  const auto stripes = [&](const Vec3& p) { const double z = T(p)[1]; return 0.0115 - min(abs(z - front - 0.045), abs(z - back - 0.045)); };
  press(k, [&](const Vec3& p, std::string_view part) { return inside(p, part) + 0.012; });
  const List<List<Seam>> lines = cloth(k, "knit", 0.006, inside);
  cloth(k, "stripe", 0.0074, [&](const Vec3& p, std::string_view part) { return part == "thigh" || part == "neck" ? -0.01 : min(inside(p, part), stripes(p)); });
  for (const List<Seam>& l : lines) {
    Vec3 c;
    for (const Seam& e : l) c.add(e.p);
    c.multiplyScalar(1 / double(l.size()));
    const bool up = c.distanceTo(neck) < a.r * 0.9;
    hem(k, "rib", l, up ? a.r * 0.2 : 0.0095);
    if (up) hem(k, "rib", mapped(l, [&](const Seam& e) { return Seam{e.p.clone().addScaledVector(a.ahead, a.r * 0.26), e.skin}; }), a.r * 0.185);
  }
}

void strawhat(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.78, hs = headOf(k.traits);
  const Mat4 M4 = onHead(k, -6, {.up = -r * 0.2, .tilt = -4}).scale(Vec3(r, r, r));
  const Skin H = k.on(a.bone);
  const auto P = [&](double x, double y, double z) { return Vec3(Vec3(x, y, z).applyMatrix4(M4)); };
  // rows of plait, and a brim that has been sat on
  const auto bend = [](Vec3& p, double q) { const double e = hypot(p.x, p.z); if (e > 1.05) p.y += (0.1 * sin(q * 3 + 0.8) + 0.12 * sin(q * 2)) * (e - 1.05); };
  List<V2> plait{{2.02, -0.02}, {2.08, 0.03}};
  for (int i = 0; i <= 14; i++) plait.push_back({lerp(2.04, 1.0, double(i) / 14), 0.07 + (i % 2 ? 0.02 : 0)});
  for (int i = 0; i <= 16; i++) { const double q = (double(i) / 16) * PI * 0.5; plait.push_back({max(0.001, pow(cos(q), 0.55) * (i % 2 ? 1.0 : 0.965)), 0.1 + pow(sin(q), 0.85) * 1.02}); }
  lathe(k.sink("straw"), plait, M4, H, {.cols = k.n(34), .warp = bend});
  lathe(k.sink("straw"), {{2.02, -0.02}, {1.5, 0.01}, {0.98, 0.02}}, M4, H, {.cols = k.n(34), .warp = bend, .flip = true});
  lathe(k.sink("ribbon"), {{1.0, 0.1}, {1.07, 0.12}, {1.06, 0.44}, {0.99, 0.46}}, M4, H, {.cols = k.n(28)});
  const Vec3 at = P(0.98, 0.3, 0.42), n = at.clone().sub(P(0, 0.3, 0)).normalize(), x = Vec3(0, 1, 0).cross(n).normalize(), y = Vec3().crossVectors(n, x);
  for (int i = 0; i < 9; i++) {
    const double q = (double(i) / 9) * TAU;
    const Vec3 d = x.clone().multiplyScalar(cos(q)).addScaledVector(y, sin(q)).addScaledVector(n, 0.25);
    k.lock(at.clone().addScaledVector(n, r * 0.1), d, {.len = r * 0.42, .wide = r * 0.115, .thick = 0.3, .droop = -0.05, .flat = n.clone().cross(d), .skin = H, .sink = "petal", .belly = 0.7});
  }
  k.bead("middle", at.clone().addScaledVector(n, r * 0.14), {r * 0.13, r * 0.13, r * 0.1}, H, {.rows = 6, .cols = 9});
  // held by a ribbon under the chin
  const V3 jaw = k.j("Jaw"), w = k.skel.has("LeftWattle") ? k.j("LeftWattle") : V3{0, jaw[1] - 0.02 * hs, jaw[2] - 0.012};
  k.sides([&](int s) {
    Onto cheek = k.flesh.onto({0.05 * s, (P(0, 0, 0).y + w[1]) / 2, w[2] - 0.058});
    Onto chin = k.flesh.onto({0.022 * s, w[1] - 0.014, w[2] - 0.045});
    k.cord("ribbon", {P(1.02 * s, 0.05, 0.1), cheek.p.add(Vec3(0.007 * s, 0, 0)), chin.p.add(Vec3(0, -0.006, 0.0)), {0, w[1] - 0.026, w[2] - 0.042}}, Girth(0.0022, 0.0055), H);
  });
}

void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.82;
  const Mat4 m = onHead(k, 6, {.up = -r * 0.12, .tilt = -6}).scale(Vec3(r, r, r));
  const Skin s = k.on(a.bone);
  constexpr int n = 5;
  const auto P = [&](double q, double h, double o = 0) { return Vec3(Vec3(sin(q) * (1 + 0.2 * h + o), h, cos(q) * (1 + 0.2 * h + o)).applyMatrix4(m)); };
  const auto wall = [&](double g, double sign) {
    sheet(k.sink("gold"), 6, 60, [&](double u, double v, Vec3& out) {
      const double q = u * TAU, f = mod(mod(u * n, 1) + 1, 1);
      out = P(q, v * (0.5 + 0.72 * pow(abs(f * 2 - 1), 1.5)), g);
    }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(P(0, 0, -1)).multiplyScalar(sign); }, true);
  };
  wall(0, 1);
  wall(-0.08, -1);
  for (const V2& e : {V2{0.02, 0.09}, V2{0.38, 0.05}}) sweep(k.sink("gold"), circle(30, [&](double q) { return P(q, e[0], 0.02); }), r * e[1], s, {.closed = true, .cols = 7});
  lathe(k.sink("velvet"), {{0.95, 0.1}, {1.0, 0.42}, {0.86, 0.72}, {0.5, 0.86}, {0.001, 0.8}}, m, s, {.cols = 20, .warp = [](Vec3& p, double q) { p.y += 0.05 * cos(q * n) * (p.y > 0.5 ? 1 : 0); }});
  k.bead("gold", Vec3(0, 0.88, 0).applyMatrix4(m), r * 0.15, s, {.rows = 7, .cols = 10});
  for (int i = 0; i < n; i++) {
    k.bead("pearl", P((double(i) / n) * TAU, 1.26, 0), r * 0.13, s, {.rows = 6, .cols = 9});
    k.bead("jewel", P(((i + 0.5) / n) * TAU, 0.2, 0.05), {r * 0.13, r * 0.11, r * 0.13}, s, {.rows = 5, .cols = 8});
  }
}

void satinBow(Kit& k) {
  const Anchor& a = k.need("neck");
  const double t = a.r * 0.08;
  const List<RingPoint> out = k.strap("ribbon", a.at, a.ahead, {.wide = a.r * 0.36, .thick = t, .skin = k.skinAt});
  const RingPoint& top = out[0];
  const Vec3 n = top.n.clone().add(Vec3(0, 0.25, -0.1)).normalize();
  ribbon(k, "ribbon", top.p.clone().addScaledVector(top.n, t * 0.5), n, a.r * 1.25, k.skinAt(top.p), 1.15);
}

void rubberBoots(Kit& k) {
  const Named<V2>& all = birdOf(k.skel).joints.toes;
  const auto far = [&](std::string_view n) { const V2* t = all.find(n); return t ? (*t)[0] : 0.1; };
  k.sides([&](int s, const Str& side) {
    const Vec3 b = v3(k.j(side + "Toe")), h = v3(k.j(side + "Foot"));
    const auto S = [&](const Named<double>& o) { Named<double> w; for (const auto& e : o) w.push_back({side + e.first, e.second}); return k.skel.skin(w); };
    const double len = far("Mid") + 0.034, heel = far("Back") * 0.62, half = far("Out") * 0.6 + 0.018, tall = 0.05;
    // the foot of it: a sole's outline, and over it a vamp that rises to the leg; it bends where the toes do
    const auto line = [&](double v) {
      const double z = lerp(-heel - 0.012, len, v), f = clamp((z + heel) / (len + heel), 0, 1);
      const double w = half * (0.52 + 0.48 * smoothstep(0.2, 0.72, f)) * sqrt(max(0, 1 - pow(clamp((v - 0.8) / 0.2, 0, 1), 2.4))) * sqrt(clamp(v / 0.09, 0, 1));
      return V3{z, w, lerp(tall * 1.25, tall * 0.66, smoothstep(0.3, 0.75, v)) * pow(max(0, 1 - pow(clamp((v - 0.72) / 0.28, 0, 1), 3)), 0.5) * sqrt(clamp(v / 0.1, 0, 1))};
    };
    const auto skin = [&](double x, double z) {
      const double w = smoothstep(0.2, 0.42, z / len), e = smoothstep(0.55, 0.8, z / len), o = clamp((x * s) / half, -1, 1), mid = 1 - abs(o) * 0.75;
      Named<double> W{{"Toe", 1 - w}};
      const auto along = [&](const Str& n, double q) { if (q > 0) W.push_back({"Toe" + n, w * q * (1 - e)}), W.push_back({"Tip" + n, w * q * e}); };
      along("Mid", mid);
      along(o > 0 ? "Out" : "In", 1 - mid);
      return S(W);
    };
    constexpr int rows = 18, cols = 14;
    Floats P((rows + 1) * cols * 3), H(P.size());
    List<Skin> sk;
    for (int i = 0; i <= rows; i++) {
      const V3 l = line(double(i) / rows);
      for (int j = 0; j < cols; j++) {
        const double q = (double(j) / cols) * TAU, c = cos(q), n = sin(q), px = sign(c) * pow(abs(c), 0.75) * l[1], py = 0.008 + (n > 0 ? pow(n, 0.8) * l[2] : 0);
        const int o = (i * cols + j) * 3;
        three::put(P, o, {b.x + px, py, b.z + l[0]});
        three::put(H, o, {c, n > 0 ? n : -0.4, i < 2 ? -0.6 : i > rows - 3 ? 0.8 : 0});
        sk.push_back(skin(px, l[0]));
      }
    }
    addGrid(k.sink("rubber"), rows + 1, cols, P, [&](int i, int j) -> const Skin& { return sk[i * cols + j]; }, {.closed = true, .hint = &H});
    // the sole with its heel
    const List<Vec3> edge = filled(40, [&](int i) {
      const double f = (double(i) / 40) * 2, v = f < 1 ? f : 2 - f;
      const V3 l = line(clamp(v, 0.015, 0.985));
      return Vec3(b.x + l[1] * 1.05 * (f < 1 ? 1 : -1), 0.0065, b.z + l[0]);
    });
    sweep(k.sink("sole"), edge, Girth(0.0065, 0.0065), [&](const Vec3& p) { return skin(p.x - b.x, p.z - b.z); }, {.closed = true, .cols = 6});
    // the leg of it, up to under the hock, wider at the top where the leg has room in it
    const Vec3 up = h.clone().sub(b).setLength(1);
    const auto at = [&](double f) { return Vec3(b.clone().add(Vec3(0, 0.012, -0.004)).lerp(h.clone().addScaledVector(up, -0.012), f)); };
    const auto R = [](double f) { return lerp(0.036, 0.041, f) - 0.005 * exp(-pow((f - 0.36) / 0.16, 2)); };
    const auto leg = [&](double f) { const double w = smoothstep(0.02, 0.34, f); return S({{"Toe", 1 - w}, {"Foot", w}}); };
    sweep(k.sink("rubber"), filled(13, [&](int i) { return at(0.12 + (double(i) / 12) * 0.88); }), [&](double f) { return R(f); }, [&](const Vec3&, double f) { return leg(0.12 + f * 0.88); }, {.cols = 14, .up = {0, 0, 1}});
    const Vec3 top = at(1), x(1, 0, 0), y = Vec3().crossVectors(up, x).normalize();
    const auto rim = [&](const Vec3& c, double r) { return circle(24, [&](double q) { return c.clone().addScaledVector(x, cos(q) * r).addScaledVector(y, sin(q) * r); }); };
    const Skin on = leg(1);
    sweep(k.sink("band"), rim(top, R(1) + 0.001), Girth(0.0042, 0.0075), on, {.closed = true, .cols = 7, .up = up});
    // (it is dark in there)
    Sink& sole = k.sink("sole");
    const int n0 = sole.count();
    sole.vertex(top.clone().addScaledVector(up, -0.008), up, 0, 0, on);
    for (const Vec3& p : rim(top.clone().addScaledVector(up, -0.004), R(1))) sole.vertex(p, up, p.x * 4, p.z * 4, on);
    for (int i = 0; i < 24; i++) sole.idx.insert(sole.idx.end(), {n0, n0 + 1 + ((i + 1) % 24), n0 + 1 + i});
  });
}

void basket(Kit& k) {
  const TrunkFrame T = trunk(k);
  const double slope = birdOf(k.skel).slope, r = min(0.1, k.need("girth").r * 0.68);
  const Vec3 y0 = k.flesh.hit(T(0, 0, -0.03), {0, 1, 0}, 1, true).value_or(k.need("saddle").at), c = y0.clone().add(Vec3(0, r * 0.12, 0));
  const Skin s = k.on("Body");
  const auto P = [&](double x, double y, double z) { return Vec3(c.x + x * r, c.y + y * r, c.z + z * r); };
  // woven: rods round upright stakes, in and out by turns, on a pad that takes the slope of the back
  const Mat4 M4 = Mat4().makeScale(r, r, r).setPosition(c);
  constexpr int rows = 15;
  const auto R = [](double h) { return 0.8 + 0.26 * h; };
  List<V2> wall{{0.001, 0.02}, {0.78, 0.0}};
  for (int i = 0; i <= rows; i++) { const double h = (double(i) / rows) * 1.05; wall.push_back({R(h), h}); }
  lathe(k.sink("wicker"), wall, M4, s, {.cols = 48, .warp = [](Vec3& p, double q, int i) {
    if (i < 2) return;
    const double e = 1 + 0.045 * sin(q * 12 + (i % 2 ? PI : 0));
    p.x *= e, p.z *= e;
  }});
  lathe(k.sink("wicker"), {{0.96, 0.5}, {1.02, 1.04}}, M4, s, {.cols = 24, .flip = true});
  const auto hoop = [&](double h, double e) { return circle(36, [&](double q) { return P(sin(q) * (R(h) + e), h, cos(q) * (R(h) + e)); }); };
  sweep(k.sink("rim"), hoop(1.06, 0), r * 0.085, s, {.closed = true, .cols = 7});
  sweep(k.sink("rim"), hoop(0.04, 0.02), r * 0.075, s, {.closed = true, .cols = 7});
  // two strands twisted for its handle
  for (const double o : {0.0, PI}) k.cord("rim", filled(15, [&](int i) { const double f = double(i) / 14, q = PI * f, w = f * 22 + o; return P(cos(q) * 1.08 + 0.05 * cos(w), 1.0 + sin(q) * 1.02, 0.07 * sin(w)); }), r * 0.05, s, {.cols = 6});
  lathe(k.sink("hay"), {{1.0, 0.8}, {0.7, 0.93}, {0.001, 0.96}}, M4, s, {.cols = 20, .warp = [](Vec3& p, double q) { p.y += 0.04 * sin(q * 7); }});
  for (int i = 0; i < 26; i++) {
    const double q = i * 2.4, w = 0.55 + 0.42 * mod(i * 0.37, 1);
    k.lock(P(sin(q) * w, 0.9, cos(q) * w), {sin(q * 1.7), 0.35, cos(q * 1.3)}, {.len = r * 0.42, .wide = r * 0.035, .thick = 0.4, .skin = s, .sink = "hay"});
  }
  struct Egg { double x, z, turn; std::string_view channel; };
  for (const Egg& e : {Egg{-0.34, 0.3, 24, "egg"}, Egg{0.38, 0.22, -30, "brown"}, Egg{0.02, -0.4, 70, "egg"}})
    k.bead(e.channel, P(e.x, 1.16, e.z), {r * 0.3, r * 0.4, r * 0.3}, s, {.rows = 12, .cols = 14, .warp = [](Vec3& p) { const double f = 1 - 0.16 * p.y; p.x *= f, p.z *= f; }, .turn = {e.turn * 0.8, 0, e.turn}});
  k.bead("strap", c.clone().add(Vec3(0, -r * 0.08, 0)), {r * 0.98, r * 0.2, r * 1.15}, s, {.rows = 8, .cols = 20, .turn = {-slope, 0, 0}});
  // one strap before the wings and one behind them, and a buckle on each
  const Vec3 n(0, sin((slope * PI) / 180), cos((slope * PI) / 180));
  const double w = r * 0.24, t = r * 0.055;
  const List<RingPoint> f = k.strap("strap", T(0, -0.01, 0.155), n.clone().add(Vec3(0, 0.62, 0)), {.wide = w, .thick = t, .off = 0.004});
  const RingPoint& m = f[static_cast<int>(round(f.size() * 0.5))];
  const Vec3 along(1, 0, 0), y = Vec3().crossVectors(m.n, along).normalize(), at = m.p.clone().addScaledVector(m.n, t * 0.4);
  const Skin sk = k.skinAt(m.p);
  const List<Vec3> e = mapped(List<V2>{{-1, -1}, {1, -1}, {1, 1}, {-1, 1}}, [&](const V2& q) { return Vec3(at.clone().addScaledVector(along, q[0] * w * 0.42).addScaledVector(y, q[1] * w * 0.7)); });
  for (int i = 0; i < 4; i++) k.cord("metal", {e[i], e[i].clone().lerp(e[(i + 1) % 4], 0.5), e[(i + 1) % 4]}, w * 0.09, sk, {.cols = 6});
  k.cord("metal", {at.clone().addScaledVector(along, -w * 0.4), at.clone().addScaledVector(along, w * 0.44).addScaledVector(m.n, w * 0.06)}, w * 0.07, sk, {.cols = 6});
  for (const int q : {1, -1}) {
    const Vec3 g = f[static_cast<int>(round(f.size() * (q > 0 ? 0.08 : 0.92))) % f.size()].p;
    k.cord("strap", {g, g.clone().lerp(P(0.5 * q, 0.02, 0.62), 0.5).add(Vec3(0, r * 0.12, 0)), P(0.52 * q, 0.04, 0.72)}, Girth(t * 0.7, w * 0.42), k.trunkAt);
  }
}

List<WearDef> wardrobe() {
  return {
    {.id = "chicken-jumper", .label = "Knitted jumper", .about = "For a hen that is moulting in November: a roll-neck, two holes for the wings and a stripe.", .slot = "body",
     .channels = {{"knit", {"knit", "#3f7f86"}}, {"stripe", {"knit", "#f1e3c6"}}, {"rib", {"knit", "#c9572f"}}}, .build = jumper},
    {.id = "chicken-strawhat", .label = "Straw hat", .about = "Plaited straw with a ribbon and a daisy, worn well back so that the comb gets the sun.", .slot = "head",
     .channels = {{"straw", {"straw", "#dcb964"}}, {"ribbon", {"cloth", "#3f6fa3"}}, {"petal", {"cloth", "#f6f0df"}}, {"middle", {"cloth", "#e3a72f"}}}, .build = strawhat},
    {.id = "chicken-crown", .label = "Crown", .about = "Who else would have woken everybody?", .slot = "head",
     .channels = {{"gold", {"metal", "#e4b53a"}}, {"velvet", {"felt", "#7a2140"}}, {"jewel", {"plastic", "#2f8f6a"}}, {"pearl", {"plastic", "#f4eedd"}}}, .build = crown},
    {.id = "chicken-bow", .label = "Satin bow", .about = "A ribbon round the neck with a great bow at the back, for the show table.", .slot = "neck",
     .channels = {{"ribbon", {"cloth", "#c7426a"}}}, .build = satinBow},
    {.id = "chicken-boots", .label = "Rubber boots", .about = "Two of them, for the puddle behind the barn. Three toes fit in one boot if nobody asks the toes.", .slot = "feet",
     .channels = {{"rubber", {"rubber", "#4c8a54"}}, {"sole", {"rubber", "#3b3632"}}, {"band", {"rubber", "#e6d9b4"}}}, .build = rubberBoots},
    {.id = "chicken-basket", .label = "Egg basket", .about = "A little wicker basket on two straps: she carries her own.", .slot = "back",
     .channels = {{"wicker", {"straw", "#b98848"}}, {"rim", {"straw", "#8f6230"}}, {"strap", {"leather", "#6d4226"}}, {"metal", {"metal", "#cdb06a"}}, {"egg", {"plastic", "#f0dfc3"}}, {"brown", {"plastic", "#c98f63"}}, {"hay", {"straw", "#e2c566"}}}, .build = basket},
  };
}

// ---- its colours -----------------------------------------------------------------------------------------------------------------------------------
/** One feather's colours. */
void plume(Spot& p, const Barb& b, const RGBs& c, const Traits& t) {
  const Str& pat = t.pattern;
  const std::string_view k = b.kind;
  const double u = abs(b.u), v = b.v;
  const bool small = k == "body" || k == "covert" || k == "lesser" || k == "fluff" || k == "crest" || k == "under" || k == "uppertail";
  const double rim = small ? max(edge(u, 0.65, 0.06), edge(v, 0.83, 0.04)) : max(edge(u, 0.76, 0.12), edge(v, 0.93, 0.05));
  const bool shaft = u < 0.05, quill = k == "primary" || k == "secondary" || k == "tertial", tail = k == "tail" || k == "sickle" || k == "uppertail" || k == "undertail", cape = k == "hackle" || k == "saddle", sickled = t.options["tail"] == "sickles";
  p.set(cape ? c["hackle"] : tail ? c["tail"] : k == "crest" ? c["crest"] : (k == "body" && (p.z > 0.12 || p.ny < -0.15)) || k == "fluff" ? c["breast"] : c["coat"]);
  if (quill && pat != "laced" && pat != "barred") p.mix(c["tail"], k == "primary" ? 0.85 : 0.35);
  if (k == "covert" && sickled) p.mix(c["tail"], edge(b.i, 0.1, 0.02) * (v > 0.6 ? 0.9 : 0.5));
  if (cape && pat != "barred" && pat != "laced") p.mix(c["dark"], (pat == "collared" ? 0.95 : 0.5) * (1 - edge(u, 0.5, 0.3)) * edge(v, 0.42, 0.2));
  if (k == "crest") { const bool pale = c["crest"][0] > 0.5; p.mix(pale ? c["dark"] : c["light"], (pale ? 0.4 : 0.32) * rim); return; }
  if (pat == "laced") p.mix(c["dark"], rim * (k == "fluff" ? 0.5 : 1));
  else if (pat == "barred") {
    const double gap = k == "tail" || k == "sickle" ? 0.16 : 0.235;
    p.mix(c["dark"], 0.92 * (small ? ((v > 0.6 && v < 0.83) || v < 0.1 ? 1 : 0) : edge(cos((2 * PI * (v - 0.78)) / gap), 0.05, 0.5)));
  } else {
    p.tone(t.options["plumage"] == "silk" ? 1 - 0.08 * rim : small ? 1 - 0.24 * rim : 1 - 0.3 * rim);
    if (pat == "speckled" && !cape && k != "tail" && k != "sickle") p.mix(c["dark"], 0.8 * edge(v, 0.62, 0.05) * (1 - edge(v, 0.83, 0.04))).mix(c["light"], edge(v, 0.83, 0.04));
  }
  // (a green sheen on a cock's tail)
  if (sickled && tail) p.mix(RGB{0.36, 0.62, 0.5}, 0.34 * edge(u, 0.1, 0.1) * (1 - edge(u, 0.7, 0.2)));
  if (shaft && !cape) p.tone(tail || quill ? 1.25 : 0.88);
}
void paint(Spot& p, const RGBs& c, const Traits& t) {
  if (p.part == "shank" || p.part == "toe") {
    if (p.on.empty()) scales(p, c["legs"], c["scale"]);
    else p.set(c["coat"]);
    return;
  }
  const Barb* b = barb(p);
  const Str& pat = t.pattern;
  p.set(c["coat"]);
  if (chick(t)) {
    p.mix(c["breast"], 0.9 * p.under(-12, 40));
    if (p.part == "head" || p.on == "lid") p.set(c["hackle"]);
    // a chipmunk's stripes on some of them
    if (pat != "plain") p.mix(c["dark"], edge(p.round, 58, 12) * (p.part == "trunk" || p.part == "head" ? 0.8 : 0) + edge(noise(p.x, p.y, p.z, 0.09, t.seed), 0.7, 0.05) * 0.5);
    if (b && (b->kind == "primary" || b->kind == "secondary")) p.set(c["coat"]).mix(c["tail"], 0.4);
    if (b) p.tone(1 - 0.16 * edge(abs(b->u), 0.85, 0.1));
    return;
  }
  if (b) return plume(p, *b, c, t);
  const BirdJoints& j = jointsOf(t);
  const double hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs;
  const bool neck = p.part == "neck", head = p.part == "head";
  if (neck || head) p.set(c["hackle"]);
  if (p.part == "thigh" || (p.part == "trunk" && (p.z > 0.12 || p.ny < -0.15))) p.set(c["breast"]);
  if (p.on == "lock") return;
  // the bare red face, from the beak back past the eye
  const double f = hypot((z - 0.052) / 0.046, (y - 0.014) / 0.033), ear = hypot((z - 0.004) / 0.02, (y + 0.006) / 0.022);
  if (p.part != "trunk" && p.part != "thigh" && (f < 1 || ear < 1)) p.set(c["comb"]).tone(0.9 - 0.12 * edge(f, 0.86, 0.06) + 0.1 * noise(p.x, p.y, p.z, 0.012, 3));
  else if (t.options["neck"] == "bare" && (neck || head) && y < 0.02) p.set(c["comb"]).tone(0.86 + 0.2 * noise(p.x, p.y, p.z, 0.02, 5));
  else if (!head) p.tone(0.9);
  if (p.on == "lid") p.set(c["comb"]).tone(0.82);
}

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const BirdJoints& j = jointsOf(t);
  Skel s = bird(j, {.bob = 1, .waddle = 1.2, .legs = "up", .beat = {.rate = 5}});
  if (chick(t)) return s;
  const double h = headOf(t);
  const auto at = [&](double x, double y, double z) { return V3{x * h, j.head[0] + y * h, j.head[1] + z * h}; };
  s.bone("Comb", "Head", at(0, 0.062, 0.03)).pair("Wattle", "Head", at(0.013, -0.022, 0.078)).bone("Crest", "Head", at(0, 0.055, 0.0));
  return dangle(std::move(s), {{"Comb", 0.8}, {"Wattle", -1.4}, {"Crest", 0.5}});
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), hs = headOf(k.traits);
  const TrunkFrame T = trunk(k);
  const auto h = k.local("Head", hs);
  if (chick(k.traits)) {
    f.cell = 0.014;
    f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = {{T(0, 0.02, 0.17), 0.1 * w}, {T(0, 0.01, 0.06), {0.185 * w, 0.17, 0.17}}, {T(0, 0, -0.08), {0.19 * w, 0.165, 0.17}}, {T(0, 0.02, -0.21), 0.085 * w}}, .k = 0.06});
    f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Head"}, .keys = {{k.j("Neck1"), 0.125}, {h(0, 0, 0.02), 0.11 * hs}}, .k = 0.06});
    f.ball({.part = "head", .bone = "Head", .at = h(0, 0.045, 0.06), .r = {0.125 * hs, 0.118 * hs, 0.125 * hs}, .k = 0.04});
    legs(k, {.thigh = {0.075, 0.08}, .drum = V2{0.03, 0.032}, .shank = 0.0165, .toe = 0.0135});
    f.finer('y', h(0, -0.04, 0)[1], h(0, 0.12, 0)[1], 1.4);
    return;
  }
  f.cell = 0.0135;
  const V3 tr = k.j("Tail1"), n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const bool bare = k.opt("neck") == "bare";
  // a deep breast, a full belly, and a back that dips between the neck and the tail
  f.tube({.part = "trunk", .bones = {"Chest", "Body", "Hips"}, .keys = {
    {T(0, 0.005, 0.245), {0.09 * w, 0.095, 0.1}},
    {T(0, -0.005, 0.17), {0.142 * w, 0.14, 0.158 * w}},
    {T(0, -0.02, 0.03), {0.172 * w, 0.122, 0.178 * w}},
    {T(0, -0.005, -0.11), {0.162 * w, 0.11, 0.18 * w}},
    {T(0, 0.045, -0.21), {0.112 * w, 0.09, 0.145 * w}},
    {{0, tr[1] - 0.012, tr[2] - 0.005}, {0.055, 0.05}},
  }, .k = 0.05});
  const double nk = (bare ? 0.72 : 1) * (0.7 + 0.3 * w);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {{0, n[0][1] - 0.05, n[0][2] - 0.03}, {0.115 * w, 0.115}},
    {{0, lerp(n[0][1], n[1][1], 0.8), n[1][2] - 0.01}, {0.076 * nk, 0.08 * nk}},
    {{0, n[2][1], n[2][2]}, 0.054 * nk},
    {h(0, 0.0, 0.01), 0.044 * hs},
  }, .k = 0.05});
  if (bare) {
    const Curve line = curve({v3(h(0, -0.02, 0)), v3(n[2]), v3(n[1]), v3(n[0])});
    for (int i = 0; i < 6; i++) {
      const Vec3 c = line(0.12 + i * 0.13);
      const double r = 0.05 + 0.006 * i;
      f.crease(mapped(List<double>{-1, -0.4, 0.4, 1}, [&](double a) { return Pt(sin(a * 2.4) * r, c.y - 0.02 * cos(a * 2.4), c.z + cos(a * 2.4) * r); }), 0.008, 0.005);
    }
  }
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.018, 0.038), .r = {0.046 * hs, 0.05 * hs, 0.06 * hs}, .k = 0.03 * hs});
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.002, 0.075), .r = {0.032 * hs, 0.033 * hs, 0.034 * hs}, .k = 0.02 * hs});
  f.both([&] { f.ball({.part = "head", .bone = "Head", .at = h(0.026, 0.045, 0.058), .r = {0.016 * hs, 0.01 * hs, 0.024 * hs}, .k = 0.014 * hs}); });
  legs(k, {.thigh = {0.08 * w, 0.1 * (0.5 + 0.5 * w)}, .drum = V2{0.03, 0.036}, .shank = 0.0158, .toe = 0.0128});
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.09, 0)[1], 1.7);
}

/** The long curved feathers of a cock's tail, and those that hang from his back on either side. */
void sickles(Kit& k, double tl) {
  const Vec3 a = v3(k.j("Tail1")), d = v3(k.j("Tail2")).sub(a).normalize(), up(0, -d.z, d.y);
  const double L = 0.62 * tl;
  const auto chain = k.chain(k.skel.roles.tail);
  const auto one = [&](double s, double i, double f, double out, double rise) {
    const List<Vec3> pts = mapped(List<double>{0, 0.18, 0.4, 0.62, 0.82, 1}, [&](double v) {
      return Vec3(a.clone().addScaledVector(d, L * f * (1.02 * v - 0.42 * pow(v, 2.6))).addScaledVector(up, L * f * (rise * sin(v * 2.2) - 0.62 * pow(v, 2.4))).add(Vec3(s * (0.012 + out * (0.35 + v * 0.9)), 0, 0)));
    });
    const Curve c = curve(pts);
    feather(k, "sickle", {.line = pts, .out = {s * 0.9, 0.5, 0.1}, .wide = 0.03 * (0.7 + 0.3 * f) * (0.7 + 0.3 * tl), .tip = 0.75, .cup = 0.35, .fine = 3, .skin = [&](double v) { return chain(c(v)); }, .i = i});
  };
  for (const int s : {1, -1}) {
    one(s, 0, 1.12, 0.012, 0.5);
    one(s, 0.2, 0.92, 0.03, 0.44);
    one(s, 0.4, 0.8, 0.045, 0.32);
    one(s, 0.6, 0.66, 0.056, 0.2);
    one(s, 0.8, 0.54, 0.062, 0.06);
  }
  const TrunkFrame T = trunk(k);
  const double fl = k.b("fluff");
  plumage(k, {.line = {T(0, 0.02, -0.06), T(0, 0.04, -0.15), T(0, 0.055, -0.22)}, .gap = 0.03, .len = 0.17 * fl, .wide = 0.0145, .kind = "saddle", .tip = 0.7, .rise = 0.07,
    .where = [](const PlumageAt& q) { return q.n.y > 0.28 ? 1 : 0; },
    .way = [](const Vec3& p, const Vec3& q) { return Vec3(sign(p.x) * abs(q.x) * 0.5, -0.75, -0.8); }, .fine = 4, .droop = 0.12, .lift = 0.01});
}

/** A silkie's puff: locks from the crown out over it on all sides. (`globe` in birds.h is the one of real feathers.) */
void puff(Kit& k, const Kit::Local& h, double hs, double fl) {
  const Vec3 c = v3(h(0, 0.05, 0.012));
  const Skin skin = k.on("Crest");
  constexpr int n = 120;
  const double R = 0.05 * hs * (0.75 + 0.25 * fl);
  for (int i = 0; i < n; i++) {
    const double y = 1 - (double(i) / n) * 1.45, a = i * 2.39996, r = sqrt(max(0, 1 - y * y));
    const Vec3 d(cos(a) * r, y, sin(a) * r);
    // (the eyes see out from under it)
    if (d.z > 0.15 && d.y < 0.3) continue;
    k.lock(c.clone().addScaledVector(d, R * 0.62), d.clone().add(Vec3(0, 0.05 - 0.5 * r, d.z > 0 ? 0 : -0.12)).normalize(), {.len = R * 1.05, .wide = 0.0135 * hs, .thick = 0.6, .droop = 0.35, .skin = skin, .on = "lock"});
  }
}
/** Feathers down the leg and out over the toes. */
void feathered(Kit& k, double fl) {
  k.sides([&](int s, const Str& side) {
    const V3 toe = k.j(side + "Toe");
    const Skin on = k.on(side + "Toe");
    for (int i = 0; i < 15; i++) {
      const double a = lerp(-0.2, 2.7, double(i) / 14), x = sin(a) * s, z = cos(a);
      k.lock({toe[0] + x * 0.016, 0.034 + 0.018 * (i % 2), toe[2] + z * 0.016}, {x, -0.05 + 0.12 * (i % 3), z}, {.len = 0.09 * fl * (0.8 + 0.2 * (i % 2)), .wide = 0.0165, .thick = 0.4, .droop = 0.2, .skin = on});
    }
  });
}

/** One blade over the crown, notched into points that lean back, its end free of the head. */
void blade(Kit& k, const Kit::Local& h, double hs, double m) {
  constexpr int n = 46, c = 9, spikes = 5;
  Floats P((n + 1) * c * 3), H(P.size());
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const double s = double(i) / n, z = lerp(0.098, -0.035, s);
    const Opt<Vec3> top = k.flesh.hit(h(0, 0.02, max(z, 0.0)), {0, 1, 0});
    const double y0 = (top ? top->y : h(0, 0.07, 0)[1]) - 0.006 * hs + (z < 0 ? -z * 0.2 * hs : 0), env = pow(sin(PI * pow(clamp(s * 0.94 + 0.02, 0, 1), 0.85)), 0.55), f = mod(s * spikes, 1), tooth = s > 0.97 ? 0 : pow(1 - abs(f * 2 - 1.1) / 1.1, 0.9);
    const double high = hs * m * (0.02 + 0.017 * env + 0.03 * env * clamp(tooth, 0, 1)) * (s > 0.86 ? lerp(1, 0.35, (s - 0.86) / 0.14) : 1), wide = 0.0075 * hs * (0.7 + 0.3 * m) * pow(sin(PI * clamp(s * 0.9 + 0.05, 0, 1)), 0.4);
    for (int j = 0; j < c; j++) {
      const double q = (double(j) / (c - 1)) * PI, y = pow(sin(q), 0.75) * high, x = sign(cos(q)) * pow(abs(cos(q)), 0.6) * wide * (1 - 0.45 * (y / high)), lean = (y / (0.06 * hs)) * 0.014 * hs;
      const int o = (i * c + j) * 3;
      three::put(P, o, {x, y0 + y, h(0, 0, z)[2] - lean});
      three::put(H, o, {cos(q), sin(q), 0});
      const double w = smoothstep(0.1, 0.9, y / (0.075 * hs));
      skins.push_back(k.skel.skin({{"Head", 1 - w}, {"Comb", w}}));
    }
  }
  addGrid(k.sink("comb"), n + 1, c, P, [&](int i, int j) -> const Skin& { return skins[i * c + j]; }, {.hint = &H});
}
/** Comb, wattles and ear lobes. */
void headgear(Kit& k, const Kit::Local& h, double hs, double m, std::string_view kind, bool cock) {
  const Skin H = k.on("Head");
  if (m > 0.05) {
    if (kind == "single") blade(k, h, hs, m);
    else if (kind == "horns") k.sides([&](int s) { k.spike("comb", {h(0.008 * s, 0.045, 0.085), h(0.016 * s, 0.075, 0.09), h(0.032 * s, 0.1, 0.078)}, 0.0095 * hs, H, {.tip = 0.35, .cols = 8, .steps = 7}); });
    else {
      // a low cushion sunk on the crown, warty: a rose with a spike behind, or a walnut over the beak
      const bool rose = kind == "rose";
      const double g = 0.7 + 0.4 * m;
      k.bead("comb", h(0, rose ? 0.062 : 0.05, rose ? 0.058 : 0.082), {0.021 * hs * g, 0.02 * hs * g, (rose ? 0.042 : 0.026) * hs * (0.8 + 0.2 * g)}, H, {.rows = 22, .cols = 30, .warp = [&](Vec3& p) {
        const double d = cells(p.x * 0.9, p.y, p.z * (rose ? 1.7 : 1), 0.42, 5).d;
        p.multiplyScalar(1 + 0.2 * (1 - smoothstep(0, 0.55, d)) * smoothstep(-0.3, 0.2, p.y));
        if (rose && p.z < -0.35) { const double e = (-p.z - 0.35) / 0.65; p.x *= 1 - 0.8 * e, p.y = p.y * (1 - 0.7 * e) + 0.55 * e, p.z -= 0.35 * e; }
      }, .turn = {rose ? 14.0 : 24.0, 0, 0}});
    }
    const double wt = kind == "walnut" ? 0.5 : 0.45 + 0.55 * m;
    k.sides([&](int s, const Str& side) {
      const Vec3 j = v3(k.j(side + "Wattle"));
      const double l = 0.034 * hs * wt * (cock ? 1.15 : 1);
      k.bead("comb", j.clone().add(Vec3(0.002 * s, -l * 0.82, 0)), {0.0075 * hs * (0.7 + 0.3 * wt), l, 0.021 * hs * (0.55 + 0.45 * wt)}, k.on(side + "Wattle"), {.rows = 10, .cols = 12, .warp = [](Vec3& p) { const double f = (1 - p.y) / 2; p.z *= 0.55 + 0.55 * f; p.x *= 1 + 0.12 * sin(p.z * 9) * f; }, .turn = {-8, 0, 5.0 * s}});
    });
  }
  k.sides([&](int s) { k.bead("lobe", h(0.0445 * s, -0.012, 0.004), {0.006 * hs, 0.0165 * hs, 0.0125 * hs}, H, {.rows = 8, .cols = 10, .turn = {0, 12.0 * s, 0}}); });
}

/** What a chick has: down, a big dark eye, wings no longer than a thumb. */
void young(Kit& k, const Kit::Local& h, double hs) {
  const double fl = k.b("fluff"), wl = k.b("wings");
  const V3 tip = birdOf(k.skel).beak, at = h(0, 0.0, 0.17), eye = h(0.1, 0.062, 0.1);
  k.eye({.at = k.j("LeftEye"), .r = 0.03 * hs, .dir = {1, 0.05, 0.62}, .iris = 0.98, .pupil = 0.86, .lid = 12, .rim = 0.14, .glint = 0.3});
  beak(k, {.at = at, .len = tip[2] - at[2], .wide = 0.036 * hs, .high = 0.032 * hs, .low = 0.022 * hs, .full = 0.7, .hook = 0.08, .tip = 0.7});
  ShagOptions o{.len = 0.064 * fl, .wide = 0.0175, .thick = 0.6, .droop = 0.12, .gap = 0.031, .rise = 0.5, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.45, -0.9); }, .vary = 0.8};
  k.shag([](const ShagAt& q) { return q.part == "trunk" || q.part == "neck" ? 1 : q.part == "thigh" ? 0.8 : 0; }, o);
  const double front = h(0, 0, 0.165)[2], brow = h(0, 0.02, 0)[1];
  o.len = 0.042 * fl, o.wide = 0.0135, o.gap = 0.0265;
  o.way = [=](const Vec3& p, const Vec3& n) { return Vec3(n.x * 0.2, p.y < brow ? -0.5 : 0.1, -0.9); };
  k.shag([=](const ShagAt& q) { return q.part == "head" && hypot(abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > 0.048 * hs && q.z < front ? 1 : 0; }, o);
  wing(k, {.primaries = 6, .secondaries = 6, .tertials = 2, .long_ = {0.08 * wl, 0.1 * wl, 0.1 * wl, 0.1 * wl, 0.07 * wl}, .wide = 0.022, .coverts = 2, .thick = 0.024, .off = 0.02});
  claws(k, 0.022, 0.006);
  places(k, {0.036, 0.034});
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t);
  const auto h = k.local("Head", hs);
  if (chick(t)) return young(k, h, hs);
  const double fl = k.b("fluff"), tl = k.b("tail"), wl = k.b("wings");
  const TrunkFrame T = trunk(k);
  const V3 tip = birdOf(k.skel).beak, n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const bool silk = k.opt("plumage") == "silk", bare = k.opt("neck") == "bare", sick = k.opt("tail") == "sickles";
  k.eye({.at = k.j("LeftEye"), .r = 0.0168 * hs, .dir = {1, 0.05, 0.45}, .iris = 0.86, .pupil = 0.5, .lid = sick ? 20.0 : 13.0, .slant = sick ? 16.0 : 2.0, .rim = 0.3});
  const V3 at = h(0, -0.003, 0.09);
  beak(k, {.at = at, .len = tip[2] - at[2], .wide = 0.024 * hs, .high = 0.023 * hs, .low = 0.016 * hs, .full = 0.78, .hook = 0.16, .tip = 0.66});
  // the body in its rows, bigger towards the tail; those of the breast come down over the bend of the wing
  const double y0 = k.j("LeftShin")[1];
  if (!silk) {
    plumage(k, {.line = {T(0, 0.005, 0.31), T(0, -0.01, 0.2), T(0, -0.01, 0.05), T(0, 0, -0.1), T(0, 0.045, -0.2), k.j("Tail1")}, .gap = 0.052, .len = 0.105 * fl, .wide = 0.036, .rise = 0.16, .where = [=](const PlumageAt& q) {
      return q.part == "head" || (bare && q.part == "neck") ? 0 : (q.p.y < y0 + 0.06 ? 0.85 : 1) * lerp(0.82, 1.1, q.s);
    }});
    if (!bare) plumage(k, {.line = {h(0, -0.008, 0.0), n[2], n[1], {0, n[0][1] - 0.01, n[0][2]}}, .gap = sick ? 0.026 : 0.03, .len = 0.125 * (0.6 + 0.4 * fl) * (sick ? 1.4 : 1), .wide = 0.0165, .kind = "hackle", .tip = 0.6, .rise = 0.07,
      .where = [](const PlumageAt& q) { return q.s < 0.1 && q.n.z > 0.1 ? 0 : (0.55 + 0.6 * q.s) * (q.n.z > 0.45 ? 1 - 0.55 * q.s : 1); },
      .way = [](const Vec3&, const Vec3& q) { return Vec3(q.x * 0.55, -1, -0.42); }, .fine = 4, .lift = sick ? 0.013 : 0.004});
    else plumage(k, {.line = {{0, n[0][1] + 0.01, n[0][2]}, {0, n[0][1] - 0.05, n[0][2] - 0.04}}, .gap = 0.03, .len = 0.08, .wide = 0.026, .kind = "body", .rise = 0.22});
    tufts(k, "fluff", [](const ShagAt& q) { return q.part == "thigh" && q.s > 0.18 ? (q.s > 0.9 ? 0.6 : 1) : 0; }, {.gap = 0.04, .len = 0.075 * fl, .wide = 0.026, .rise = 0.2, .way = [](const Vec3&, const Vec3& q) { return Vec3(q.x * 0.2, -1, -0.3); }});
  } else {
    // hair more than feathers: long soft locks, lying anyhow
    ShagOptions o{.len = 0.086 * fl, .wide = 0.0165, .thick = 0.6, .droop = 0.42, .gap = 0.0325, .rise = 0.36, .way = [](const Vec3&, const Vec3& q) { return Vec3(q.x * 0.35, -0.7, -0.75); }, .vary = 0.8};
    k.shag([](const ShagAt& q) { return q.part == "trunk" || (q.part == "neck" && q.s < 0.94) ? 0.95 : 0; }, o);
    o.len = 0.085 * fl, o.gap = 0.033;
    o.way = [](const Vec3&, const Vec3& q) { return Vec3(q.x * 0.6, -1, -0.1); };
    k.shag([](const ShagAt& q) { return q.part == "thigh" ? 0.95 : q.part == "shank" ? 0.6 : 0; }, o);
  }
  wing(k, {.long_ = {0.2 * wl, 0.235 * wl, 0.24 * wl, 0.24 * wl, 0.165 * wl}, .wide = 0.03, .thick = 0.021, .camber = 0.1, .off = 0.014});
  if (k.opt("tail") == "puff") k.shag([](const ShagAt& q) { return q.part == "trunk" && q.s > 0.8 ? 1 : 0; }, {.len = 0.15 * tl * 1.5, .wide = 0.02, .thick = 0.5, .droop = 0.35, .gap = 0.024, .rise = 0.75, .way = [](const Vec3&, const Vec3& q) { return Vec3(q.x * 0.5, 0.35, -1); }});
  else tailFan(k, {.n = 14, .len = [=](double m) { return (0.27 - 0.06 * m * m) * tl; }, .wide = 0.037, .open = sick ? 40.0 : 56.0, .tent = 68, .droop = -0.05, .coverts = 3, .fine = 2});
  if (sick) sickles(k, tl);
  if (k.opt("crest") == "globe") {
    if (silk) puff(k, h, hs, fl);
    else globe(k, h(0, 0.055, 0.012), 0.058 * hs * (0.75 + 0.25 * fl), 0.02 * hs);
  }
  if (k.opt("feet") == "feathered") feathered(k, fl);
  claws(k, 0.03, 0.0065);
  if (sick) k.sides([&](int s, const Str& side) {
    const V3 b = k.j(side + "Toe"), f = k.j(side + "Foot"), q{lerp(b[0], f[0], 0.42) - s * 0.008, lerp(b[1], f[1], 0.42), lerp(b[2], f[2], 0.42) - 0.006};
    k.spike("claw", {q, {q[0] - s * 0.016, q[1] + 0.004, q[2] - 0.022}, {q[0] - s * 0.022, q[1] + 0.018, q[2] - 0.04}}, 0.0085, k.on(side + "Foot"), {.cols = 7, .steps = 6});
  });
  headgear(k, h, hs, k.b("comb"), k.opt("comb"), sick);
  places(k, silk ? V2{0.04, 0.034} : V2{0.02, 0.021});
  // a hat sits behind the comb
  if (const Opt<Vec3> back = k.flesh.hit(h(0, 0.02, 0.012), {0, 1, -0.35})) k.anchor("hat", {.bone = "Head", .at = *back, .up = {0, 1, -0.42}, .r = 0.047 * hs});
}

SpeciesDef chicken() {
  Rec<ChannelLook> channels = BIRD_CHANNELS();
  channels["comb"] = {"skin", "comb"};
  channels["lobe"] = {"skin", "lobe"};
  return {
    .id = "chicken",
    .label = "Chicken",
    .about = "Hen, cock and chick, from a barnyard layer to a silky ball of fluff.",
    .group = "farm",
    .plan = "bird",
    .scale = 0.44,
    .sliders = {
      {"legs", {"Legs", 0.6, 1.6}},
      {"bulk", {"Bulk", 0.65, 1.4}},
      {"neck", {"Neck", 0.6, 1.6}},
      {"head", {"Head", 0.8, 1.6}},
      {"stance", {"Stance", 0, 34, 4}},
      {"tail", {"Tail", 0.3, 1.5}},
      {"wings", {"Wings", 0.6, 1.4}},
      {"comb", {"Comb", 0, 2.2}},
      {"fluff", {"Fluff", 0.4, 1.6}},
    },
    .options = {
      {"age", {"Age", {"grown", "chick"}}},
      {"comb", {"Comb", {"single", "rose", "walnut", "horns"}}},
      {"tail", {"Tail", {"fan", "sickles", "puff"}}},
      {"plumage", {"Plumage", {"feathers", "silk"}}},
      {"neck", {"Neck", {"hackles", "bare"}}},
      {"crest", {"Crest", {"none", "globe"}}},
      {"feet", {"Feet", {"clean", "feathered"}}},
    },
    .patterns = {"plain", "laced", "barred", "speckled", "collared"},
    .colors = {{"coat", "#a8592b"}, {"hackle", "#cf8136"}, {"breast", "#b9693a"}, {"tail", "#3b2a24"}, {"dark", "#2c2422"}, {"light", "#f2e3c6"}, {"crest", "#f4efe4"}, {"comb", "#cf2f2a"}, {"lobe", "#d8544a"}, {"eyes", "#e08a2a"}, {"beak", "#dcae58"}, {"beakTip", "#a97a3c"}, {"mouth", "#8c3c3a"}, {"legs", "#e0ae45"}, {"scale", "#8f6726"}, {"claws", "#6b5636"}},
    .breeds = {
      {"hen", {.label = "Hen", .about = "The brown layer of every farmyard."}},
      {"rooster", {.label = "Rooster", .about = "The cock of the yard: a golden collar, a green tail of sickles and a comb he is proud of.", .size = 1.2, .body = {{"stance", 17}, {"neck", 1.18}, {"legs", 1.18}, {"comb", 1.75}, {"tail", 1.15}, {"head", 1.04}, {"bulk", 1.02}}, .options = {{"tail", "sickles"}}, .colors = {{"coat", "#8c3420"}, {"hackle", "#e8a23a"}, {"breast", "#23302c"}, {"tail", "#1f3d38"}, {"dark", "#1d2322"}}}},
      {"chick", {.label = "Chick", .about = "Three days old, and all of it down.", .size = 0.4, .body = {{"comb", 0}}, .options = {{"age", "chick"}}, .colors = {{"coat", "#f3cf57"}, {"hackle", "#f6d868"}, {"breast", "#f8e28c"}, {"tail", "#dcae3c"}, {"dark", "#b07f35"}, {"beak", "#e9a558"}, {"beakTip", "#d98c45"}, {"legs", "#e9a558"}, {"scale", "#b9743a"}, {"eyes", "#2a1c16"}, {"claws", "#c98a4a"}}, .manner = {.tempo = 1.35}}},
      {"silkie", {.label = "Silkie", .about = "Feathers like fur, a puff on its head and trousers down to its toes.", .size = 0.8, .body = {{"legs", 0.72}, {"bulk", 1.12}, {"neck", 0.8}, {"stance", 6}, {"comb", 0.8}, {"fluff", 1.25}, {"tail", 0.6}, {"head", 1.05}}, .options = {{"comb", "walnut"}, {"tail", "puff"}, {"plumage", "silk"}, {"crest", "globe"}, {"feet", "feathered"}}, .colors = {{"coat", "#f2eee4"}, {"hackle", "#faf7f0"}, {"breast", "#f6f2ea"}, {"tail", "#ece6da"}, {"dark", "#b8ae9e"}, {"crest", "#fbf9f3"}, {"comb", "#5b2e44"}, {"lobe", "#4fa3b0"}, {"eyes", "#2b1a18"}, {"beak", "#5a6170"}, {"beakTip", "#434a57"}, {"legs", "#5d6675"}, {"scale", "#343b48"}, {"claws", "#8d93a0"}}}},
      {"game", {.label = "Game cock", .about = "All leg and temper, upright and hard-feathered.", .size = 1.15, .body = {{"stance", 31}, {"legs", 1.5}, {"neck", 1.5}, {"bulk", 0.74}, {"tail", 0.72}, {"comb", 0.5}, {"fluff", 0.72}, {"head", 0.95}}, .options = {{"tail", "sickles"}, {"comb", "rose"}}, .pattern = "collared", .colors = {{"coat", "#b9552a"}, {"hackle", "#e0912f"}, {"breast", "#2b2a2b"}, {"tail", "#22302f"}, {"legs", "#9aa06a"}, {"scale", "#5c6138"}, {"eyes", "#d8502a"}}, .manner = {.neck = 4}}},
      {"nakedneck", {.label = "Naked neck", .about = "Bare and red from the breast to the ears, and none the worse for it.", .body = {{"neck", 1.3}, {"legs", 1.12}, {"comb", 1.1}, {"stance", 10}}, .options = {{"neck", "bare"}}, .pattern = "speckled", .colors = {{"coat", "#6b4430"}, {"hackle", "#7a4c33"}, {"breast", "#7b4d36"}, {"tail", "#2c2320"}, {"light", "#ead9bd"}}}},
      {"bantam", {.label = "Bantam", .about = "A pocket cock with his breast out and his tail against his head.", .size = 0.6, .body = {{"stance", 27}, {"legs", 0.68}, {"bulk", 1.02}, {"neck", 0.95}, {"tail", 1.25}, {"comb", 1.9}, {"head", 1.22}}, .options = {{"tail", "sickles"}}, .pattern = "speckled", .colors = {{"coat", "#c9762f"}, {"hackle", "#e6a347"}, {"breast", "#d08a45"}, {"tail", "#2a2f36"}, {"light", "#fbf3e0"}}, .manner = {.neck = -4}}},
      {"crested", {.label = "Crested", .about = "A silver-laced lady under a hat of her own feathers.", .size = 0.95, .body = {{"neck", 1.05}, {"comb", 0.5}, {"legs", 1.05}, {"stance", 9}}, .options = {{"comb", "horns"}, {"crest", "globe"}}, .pattern = "laced", .colors = {{"coat", "#f1ece0"}, {"hackle", "#f1ece0"}, {"breast", "#f1ece0"}, {"tail", "#efe9dc"}, {"dark", "#22201f"}, {"crest", "#26241f"}, {"lobe", "#f3efe6"}, {"legs", "#8f98a3"}, {"scale", "#4d555f"}, {"beak", "#8d8a84"}, {"beakTip", "#5b5955"}}}},
      {"laced", {.label = "Laced", .about = "Broad, round and matronly, every feather edged in black.", .size = 1.08, .body = {{"bulk", 1.28}, {"legs", 0.82}, {"neck", 0.85}, {"tail", 0.85}, {"fluff", 1.15}, {"comb", 0.75}}, .options = {{"comb", "rose"}}, .pattern = "laced", .colors = {{"coat", "#d9953f"}, {"hackle", "#d9953f"}, {"breast", "#dd9f4c"}, {"tail", "#2a2422"}, {"dark", "#231d1b"}}}},
      {"barred", {.label = "Barred", .about = "Striped grey and white like a cook's trousers.", .size = 1.05, .body = {{"bulk", 1.1}, {"comb", 1.1}}, .pattern = "barred", .colors = {{"coat", "#dcdad4"}, {"hackle", "#dcdad4"}, {"breast", "#dcdad4"}, {"tail", "#d2d0ca"}, {"dark", "#3a3f47"}, {"light", "#ecebe6"}, {"eyes", "#c9702a"}}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = channels,
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.05 ? 2.2 : y < 0.2 ? 1.4 : 1; },
    .manner = {.tail = 0},
    .gaits = {
      {"walk", {.time = 1.05, .stride = 1.12, .down = 0.62, .lift = 0.24, .curl = 46, .tip = 24}},
      {"trot", {.time = 0.72, .stride = 2.3, .lift = 0.3}},
      {"bound", {.time = 0.62, .stride = 1.9, .lift = 0.3}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_chicken() {
  bring_animals_clips_bird();
  animals::registerSpecies(animals::chicken());
}
}  // namespace fx
