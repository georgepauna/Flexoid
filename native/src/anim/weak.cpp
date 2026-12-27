#include "weak.h"

#include "../core/math.h"
#include "fallen.h"
#include "going.h"
#include "handle.h"
#include "living.h"
#include "manner.h"
#include "moves.h"
#include "parts.h"
#include "spells.h"
#include "story.h"
#include "weight.h"

namespace fx::anim {
namespace {

// ---- fainting ---------------------------------------------------------------------------------------------------------------

/** The hips from the heels' line as somebody sits on their heels, and how far to the left they lie in the end. */
constexpr double SAT = 0.24, OVER = 0.4;
/** The legs, folded as they were sat on: the under one and the upper one. */
constexpr Leg UNDER{.down = 0.32, .fwd = -0.1, .out = -0.1, .pitch = 84}, UPPER{.down = 0.4, .fwd = 0.02, .out = -0.09, .pitch = 66};
constexpr struct { double sat = 0.78, tip = 1.0, on = 1.52; } S;
/** The hips on the way down, `t` seconds after the knees gave. */
struct Swoon {
  Curve y = curve({{0, -0.05}, {0.2, -0.12}, {0.45, -0.34}, {S.sat, -0.69}, {0.88, -0.705}, {S.tip, -0.7}, {1.25, -0.755}, {S.on, -0.865}, {1.62, -0.855}, {1.74, -0.86}, {9, -0.86}});
  Curve x = curve({{0, 0}, {S.sat, 0}, {S.tip, 0.03}, {1.25, 0.18}, {S.on, OVER - 0.02}, {1.66, OVER}, {9, OVER}});
  Curve z = curve({{0, 0.01}, {0.3, 0.08}, {S.sat, SAT}, {9, SAT}});
  Curve roll = curve({{0, 0}, {S.sat, -3}, {S.tip, -12}, {1.25, -44}, {S.on, -84}, {1.62, -88}, {1.74, -86}, {9, -86}});
  Curve lean = curve({{0, 4}, {0.3, -4}, {S.sat, 7}, {S.tip, 12}, {1.4, 10}, {S.on, 12}, {9, 12}});
};
const Swoon& swooning() {
  static const Swoon s;
  return s;
}
/** A leg of one who lies there, kept off the ground. */
FootPose folded(const Pose& p, Hand side) {
  FootPose at = legOf(p, side, side == L ? UNDER : UPPER);
  at.y = max(at.y, 0.085);
  return at;
}
/** `t` seconds after the knees gave: down onto the heels, and over to the left; `z` how far ahead of the clip's place all of it is (leg lengths), `b` the breath of one who lies there. */
void swoon(Pose& p, double t, double z = 0, double b = 0) {
  const Swoon& at = swooning();
  const double limp = smoothstep(0, 0.4, t), sit = smoothstep(0.05, S.sat, t), over = smoothstep(S.sat + 0.1, S.on, t), hit = settle(t - S.on, 2.6, 7), bump = settle(t - S.sat, 2.6, 8);
  p.hips(at.x(t), at.y(t), at.z(t) + z, at.lean(t), 0, at.roll(t));
  p.spine(8 + 18 * limp + 7 * bump + 4 * over + 1.2 * b, 14 * over, 3 * over - 5 * hit);
  p.head(8 + 26 * smoothstep(0, 0.3, t) + 9 * bump - 22 * over, 24 * over, -20 * over + 9 * hit);
  const ArmPose HANG{.raise = -86, .swing = 3, .twist = -10, .elbow = 6, .shrug = -6};
  p.arm(L, mixArm(mixArm(REST, HANG, limp), {.raise = 10, .fwd = 70, .twist = 0, .elbow = 30}, over));
  p.arm(R, mixArm(mixArm(REST, HANG, limp), {.raise = -34, .fwd = 80, .twist = 0, .elbow = 30, .wrist = {-40, 0, 0}}, smoothstep(1.16, S.on + 0.16, t)));
  p.reach(L, {.at = {OVER + lerp(0.5, 0.8, smoothstep(1.1, S.on + 0.06, t)), 0.06 + 0.3 * (1 - smoothstep(1.1, S.on - 0.02, t)), 0.46 + z * LEG}, .space = "world", .elbow = {0, -0.6, 1}, .roll = 30, .mix = smoothstep(1.06, 1.36, t)});
  p.reach(R, {.at = {-OVER - 0.4, 0.055 + 0.4 * (1 - smoothstep(S.on - 0.1, S.on + 0.2, t)), 0.44 + SAT + z * LEG}, .space = "world", .elbow = {-0.2, -1, 0.3}, .roll = 70, .mix = smoothstep(1.2, S.on + 0.16, t)});
  p.fingers(both, lerp(0.45, 0.28, limp));
  for (const Hand side : {L, R}) {
    const double s = side == L ? 1 : -1;
    p.foot(side, footMix({.x = s * lerp(0.07, 0.09, sit), .z = z + 0.02 * s * (1 - sit), .pitch = 76 * sit, .yaw = lerp(16, -2, sit)}, folded(p, side), smoothstep(S.sat, S.tip + 0.16, t)));
  }
}
constexpr double SWOON_ENDS = 9;

// ---- weak -------------------------------------------------------------------------------------------------------------------

/** On the feet, and that is all: nothing is held up that can hang. `b` the breath, `give` 0..1 a knee gone and caught again. */
void weak(Pose& p, double b = 0, double give = 0) {
  p.hips(0.02 * give, -0.052 - 0.075 * give, -0.012, 5 + 3 * give, 0, 4 * give);
  p.spine(15 + 6 * give - 1.6 * b, 3 * give, -3 * give);
  p.head(23 + 5 * give + 0.8 * b, 0, 4);
  for (const Hand side : {L, R}) p.arm(side, {.raise = -85, .swing = 1, .twist = -10, .elbow = 7, .shrug = -7 + 1.4 * b});
  p.fingers(both, 0.3);
  p.foot(L, {.x = 0.07, .z = 0.04, .yaw = 16}).foot(R, {.x = -0.075, .z = -0.05, .yaw = 24});
}
const Going& weakOf() {
  static const Going g = fitted(but(goingAt(Way::walk, 1.2), [](Going& r) {
    r.time = 1.2, r.down = 0.66, r.ahead = 0.42, r.ride = -0.05, r.sink = 0.03, r.lean = {6, 12}, r.heel = {-5, 0.58, 40, 4};
    r.thigh = {0, 0, 0, 0, 14, 26, 24}, r.knee = {0, 0, 0, 0, 52, 36, 14}, r.turn = {7, 8}, r.list = 5.5, r.sway = 0.052;
  }));
  return g;
}
constexpr int PACES = 4;
/** That walk, `u` through its four strides: the feet go on by themselves and the rest is carried after them. */
void weakly(Pose& p, double u) {
  static const PoseFn walk = going(weakOf());
  static const Fn<Moves(double)> at = legs(weakOf());
  static const double D = PACES * weakOf().time;
  static const Curve nods = curve({{0, 0.2}, {1.1, 1}, {1.9, 0.5}, {2.6, 0.95}, {3.2, -0.3}, {4.0, 0}, {D, 0.2}}, true), reel = curve({{0, 0}, {0.9, 0.7}, {2.0, -0.4}, {2.9, -1}, {3.9, 0.3}, {D, 0}}, true);
  const double s = fmod(u * PACES, 1), a = s * TAU, t = u * D;
  const HipsAt h = at(paceOf(p.manner)).hips(s);
  const double n = nods(t), r = reel(t);
  walk(p, s * weakOf().time, s);
  p.spine(13 + 5 * n + 2 * cos(2 * a - 1.2), -h.yaw + 5 * cos(a - 0.5), -1.1 * h.roll + 5 * r);
  p.head(10 + 15 * n + 2.5 * cos(2 * a - 1.9), 6 * reel(t - 0.3), 7 * reel(t - 0.25));
  for (const Hand side : {L, R}) {
    const double c = (side == L ? -1 : 1) * cos(a - 0.7);
    p.arm(side, {.raise = -84, .swing = 2 - 11 * c, .twist = -10, .elbow = 9 + 4 * c, .shrug = -7});
  }
  p.fingers(both, 0.3);
}
/** Fainting out of it: walked on for one stride, the right foot brought up beside the left, and down between the two. */
struct Goes { double goes, joins, gives; };
const Goes& W() {
  static const Goes w{weakOf().time, weakOf().time + 0.3, weakOf().time + 0.16};
  return w;
}

// ---- up again ----------------------------------------------------------------------------------------------------------------

constexpr struct { double hands = 0.7, up = 2.1, set = 3.0, tries = 3.7, rises = 4.0, stood = 5.2, back = 5.7, all = 6.4; } U;
/** From where they fainted: rolled onto the hands, up on hands and knees, a foot set, once not enough, and then up over it with both hands on the knee. */
void rises(Pose& p, double t) {
  static const Curve upY = curve({{0, -0.86}, {U.hands, -0.86}, {1.2, -0.8}, {U.up, -0.53}, {2.6, -0.535}, {U.set, -0.56}, {U.tries, -0.44}, {U.rises, -0.5}, {4.7, -0.2}, {U.stood, -0.08}, {U.back, -0.06}, {U.all, -0.052}});
  static const Curve upX = curve({{0, OVER}, {U.hands, OVER}, {1.3, 0.24}, {U.up, 0}, {2.5, 0.07}, {U.set, 0.06}, {U.rises, 0.01}, {4.7, -0.01}, {U.stood, 0.05}, {U.back, 0.0}, {U.all, 0}});
  static const Curve upZ = curve({{0, SAT}, {U.hands, SAT}, {1.5, 0.3}, {U.up, 0.42}, {2.5, 0.36}, {U.set, 0.24}, {U.rises, 0.22}, {4.6, 0.26}, {U.stood, 0.14}, {U.back, 0.02}, {U.all, -0.012}});
  static const Curve upRoll = curve({{0, -86}, {U.hands, -80}, {1.4, -34}, {U.up, 0}, {2.5, 5}, {U.set, 2}, {U.all, 0}});
  static const Curve upLean = curve({{0, 12}, {U.hands, 16}, {1.4, 42}, {U.up, 66}, {2.4, 60}, {U.set, 34}, {U.tries, 38}, {U.rises, 34}, {4.7, 40}, {U.stood, 14}, {U.all, 5}});
  const double in = smoothstep(0.15, U.hands, t), press = smoothstep(U.hands, U.up, t), offR = smoothstep(2.3, 2.75, t), offL = smoothstep(2.55, 3.05, t), knee = smoothstep(2.7, 3.2, t), done = smoothstep(4.5, 5.2, t), hang = smoothstep(5.0, 5.9, t);
  const double dip = pulse(t, U.up - 0.1, 2.25, 2.35, 2.6), tries = pulse(t, U.set, 3.45, 3.75, 4.05);
  p.hips(upX(t), upY(t), upZ(t), upLean(t), 0, upRoll(t));
  p.spine(lerp(30, 4, press) + 10 * dip + 20 * knee * (1 - done) - 6 * tries + 11 * hang, 14 * (1 - in), 3 * (1 - in) + 22 * pulse(t, 0.4, 1.0, 1.4, 2.0));
  p.head(lerp(12, 24, press) + 8 * dip - 18 * tries - 4 * done * (1 - hang) + 3 * hang, 24 * (1 - in), lerp(-20, 12, smoothstep(0.1, 0.9, t)) * (1 - press) + 4 * hang);
  const ArmPose HANG{.raise = -85, .swing = 1, .twist = -10, .elbow = 7, .shrug = -7};
  p.arm(L, armWith(mixArm({.raise = 10, .fwd = 70, .twist = 0, .elbow = 30}, HANG, offL), {.wrist = V3{-78 * in * (1 - offL), 0, 0}}));
  p.arm(R, armWith(mixArm({.raise = -34, .fwd = 80, .twist = 0, .elbow = 30}, HANG, offR), {.wrist = V3{lerp(-40, -78, in) * (1 - offR), 0, 0}}));
  // (the hands go from where they lie to under the shoulders, and to the knee)
  p.reach(L, {.at = mix3({OVER + 0.8, 0.06, 0.46}, mix3({0.86, 0.06, 0.62}, {0.17, 0.06, 0.86}, smoothstep(1.2, 1.75, t)), in), .space = "world", .elbow = {lerp(0, 0.8, in), -0.6, lerp(1, -0.5, in)}, .roll = lerp(30, -60, in), .mix = 1 - offL});
  p.reach(R, {.at = mix3({-OVER - 0.4, 0.055, 0.44 + SAT}, mix3({-0.42, 0.06, 0.72}, {0.17, 0.06, 0.82}, smoothstep(1.0, 1.55, t)), in), .space = "world", .elbow = {lerp(-0.2, 0.8, in), lerp(-1, -0.6, in), lerp(0.3, -0.5, in)}, .roll = lerp(70, -60, in), .mix = 1 - offR});
  const double ky = lerp(0.5, 0.56, smoothstep(U.rises, 4.8, t)), kz = lerp(0.5, 0.42, smoothstep(U.rises, 4.8, t));
  p.reachOver(R, {.at = {0.13, ky, kz}, .space = "world", .elbow = {1, 0.2, -0.4}, .roll = -40, .mix = knee * (1 - done)});
  p.reachOver(L, {.at = {-0.025, ky + 0.045, kz - 0.05}, .space = "world", .elbow = {1, 0.2, -0.3}, .roll = -50, .mix = smoothstep(2.9, 3.35, t) * (1 - done)});
  p.fingers(both, lerp(lerp(0.28, 0.08, in), 0.3, done));
  const auto [r, high] = stepped(t, 2.5, U.set, 0.1);
  const auto [bk, by] = stepped(t, U.stood - 0.02, U.back, 0.035);
  const double tuck = smoothstep(0.7, 1.8, t), flat = smoothstep(4.0, 4.9, t);
  p.foot(L, footMix(folded(p, L), {.x = lerp(0.09, 0.07, flat), .z = 0.04 * flat, .pitch = 76 * (1 - flat), .yaw = lerp(-2, 16, flat)}, tuck));
  p.foot(R, footMix(folded(p, R), {.x = lerp(-0.09, -0.075, bk), .y = high + by, .z = 0.36 * r - 0.41 * bk, .pitch = 76 * (1 - smoothstep(2.45, 2.85, t)), .yaw = lerp(-2, 14, r) + 10 * bk}, tuck));
}

// ---- hurt, and going on ----------------------------------------------------------------------------------------------------

/** The left forearm held across the ribs. */
void nursed(Pose& p, double k = 1, double x = 0) {
  p.arm(L, rest({.shrug = 8, .wrist = V3{6, 0, 0}}));
  p.reach(L, {.at = {-0.05 + x, -0.13, 0.155}, .space = "body", .elbow = {1, -0.75, -0.1}, .roll = -86, .mix = k});
  p.fingers(L, 0.3);
}
const Going& hurtOf() {
  static const Going g = fitted(but(goingAt(Way::walk, 1.4), [](Going& r) {
    r.time = 1.0, r.down = 0.64, r.ahead = 0.42, r.ride = -0.05, r.sink = 0.018, r.lean = {9, 13}, r.heel = {-10, 0.6, 46, 4};
    r.thigh = {0, 0, 0, 0, 15, 30, 27}, r.knee = {0, 0, 0, 0, 56, 34, 10}, r.turn = {6, 8}, r.list = 3.5, r.sway = 0.036;
  }));
  return g;
}

// ---- cloth round one's own --------------------------------------------------------------------------------------------------

/** The winding takes 1.6 s, twice round; before it the cloth is laid on, after it drawn tight. */
constexpr double WIND = 1.6, LAID = 0.55, TIGHT = 0.9;
/** The hand on its way round something, `u` 0..1 the loop: over the front of it slowly, behind it fast, the end drawn out a little at each turn. */
struct Turn { double side, up, off; };
Turn turned(double u) {
  const double a = 2 * TAU * u;
  return {sin(a), 0.5 - 0.5 * cos(a), max(0.0, sin(a - 0.6))};
}
using Bound = void (*)(Pose& p, double k, double u, double pull);
/** The left upper arm, held up before the breast with the fist closed: the right hand goes round it, and the teeth hold the end as it is drawn tight. */
void bindArm(Pose& p, double k, double u, double pull) {
  const auto [x, y, off] = turned(u);
  stand(p);
  p.hips(0, -0.034 - 0.012 * k, 0, 2, 5 * k, 0);
  p.spine(5 * k + 3 * pull, 10 * k - 5 * pull, 3 * k);
  p.head(13 * k + 5 * pull, 32 * k - 6 * pull, 6 * k + 5 * pull);
  p.arm(L, mixArm(REST, {.raise = -30, .fwd = 68, .twist = 0, .elbow = 84, .shrug = 9}, k)).arm(R, rest({.shrug = 5 * k, .wrist = V3{-8 * k, 0, 0}}));
  const V3 at{-0.215 + 0.055 * x - 0.01 * off, 0.09 + 0.09 * y, 0.255 + 0.02 * off};
  p.reach(R, {.at = mix3(at, {0.2, 0.05, 0.36}, pull), .space = "body", .elbow = {0.9, -1, 0.1}, .roll = -30, .mix = smoothstep(0.35, 1, k)});
  p.fingers(L, lerp(0.45, 0.85, k)).fingers(R, lerp(0.45, 0.66, k));
}
/** The left side and the ribs: the cloth goes across the front from hand to hand and is passed on behind the back. */
void bindSide(Pose& p, double k, double u, double pull) {
  const double a = TAU * u, x = cos(a), back = 0.5 - 0.5 * cos(a);
  stand(p);
  p.hips(0.012 * k, -0.034 - 0.015 * k, 0, 3 * k, 0, -2 * k);
  p.spine(9 * k - 7 * pull, 8 * k * x * (1 - pull), -6 * k);
  p.head(24 * k - 16 * pull, 14 * k, 2 * k);
  p.arm(L, rest({.shrug = 5 * k})).arm(R, rest({.shrug = 5 * k}));
  // the right hand: over the belly to the left side, and home; the left one takes it there and goes round behind with it
  p.reach(R, {.at = mix3(mix3({0.045, -0.2, 0.215}, {0.21, -0.17, 0.04}, back), {0.24, -0.1, 0.28}, pull), .space = "body", .elbow = {1, -0.4, -0.6}, .roll = -20, .mix = k});
  p.reach(L, {.at = mix3(mix3({0.155, -0.12, 0.13}, {0.19, -0.18, -0.07}, back), {0.13, -0.12, 0.16}, pull), .space = "body", .elbow = {1, -0.3, -0.7}, .roll = -30, .mix = k});
  p.fingers(both, lerp(0.45, 0.62, k));
}
/** The right thigh, that foot set out ahead with the knee bent: both hands go round it. */
void bindThigh(Pose& p, double k, double u, double pull) {
  const auto [x, y, off] = turned(u);
  stand(p);
  p.hips(0.03 * k, lerp(-0.034, -0.2, k), -0.1 * k, lerp(2, 38, k), -8 * k, 0);
  p.spine(25 * k - 6 * pull, -7 * k, 0);
  p.head(4 * k - 4 * pull, -6 * k, 0);
  p.arm(L, rest({.swing = lerp(REST.swing, 40, k)})).arm(R, rest({.swing = lerp(REST.swing, 40, k)}));
  const auto at = [&, y = y, off = off](double s) { return V3{0.085 + 0.1 * s, 0.68 + 0.02 * y, 0.12 + 0.1 * y + 0.03 * off}; };
  const V3 right = at(1.05 + 0.2 * x), l = at(-1.1 + 0.2 * x), left{-l[0], l[1] + 0.02, l[2] + 0.02};
  p.reach(R, {.at = mix3(right, {0.27, 0.74, 0.27}, pull), .space = "world", .elbow = {1, 0.1, -0.6}, .roll = -30, .mix = k});
  p.reach(L, {.at = mix3(left, {0.1, 0.74, 0.29}, pull), .space = "world", .elbow = {1, 0.1, -0.5}, .roll = -30, .mix = k});
  p.fingers(both, lerp(0.45, 0.66, k));
}
/** The right foot out ahead of the thigh that is bound. */
void footOut(Pose& p, double k, double y) { p.foot(R, {.x = -0.075 - 0.02 * k, .y = y, .z = -0.02 + 0.3 * k, .yaw = 14}).foot(L, {.x = 0.075, .z = 0.02 - 0.03 * k, .yaw = 22}); }
/** The three clips of one: laid on, wound, drawn tight and let go. */
Named<ClipDef> binding(const Str& name, const Str& label, Bound pose, bool foot = false) {
  return {
    {name + "Ready", {.label = label + ": laid on", .group = "Act", .duration = LAID, .loop = false, .holds = true, .fn = [=](Pose& p, double t) {
      pose(p, smoothstep(0.02, 0.5, t), 0, 0);
      const auto [k, y] = stepped(t, 0.14, 0.42, 0.05);
      if (foot) footOut(p, k, y);
    }, .body = 0}},
    {name + "Hold", {.label = label + ": wound", .group = "Act", .duration = WIND, .loop = true, .fn = [=](Pose& p, double, double u) {
      pose(p, 1, u, 0);
      if (foot) footOut(p, 1, 0);
    }, .body = 0}},
    {name + "End", {.label = label + ": drawn tight", .group = "Act", .duration = TIGHT, .loop = false, .fn = [=](Pose& p, double t) {
      pose(p, 1 - smoothstep(0.42, 0.86, t), 0, pulse(t, 0.02, 0.2, 0.36, 0.7));
      const auto [k, y] = stepped(t, 0.52, 0.82, 0.04);
      if (foot) footOut(p, 1 - k, y);
    }, .body = 0}},
  };
}

// ---- and round somebody else's --------------------------------------------------------------------------------------------

/** What the two hands do on another's breast in 2.4 s, beside lying on it: one holds and the other goes over to the far side, under, and back; twice. */
constexpr double TEND = 2.4;
struct Working { V3 r, l; double bow; };
Working workingAt(double u) {
  const double a = 2 * TAU * u, s = sin(a), k = 0.5 - 0.5 * cos(a);
  return {{0.075 * s, 0.055 * k - 0.03 * k * k, 0.06 * k}, {0.02 * s, 0.012 * k, -0.03 * k}, k};
}
/** The needle: in, drawn out as far as the thread is, back; four stitches in the loop, no two as long. */
constexpr double STITCH = 3.6;
void add(Pose& p, Hand side, const V3& v) {
  Reach r = *p.reachOf(side);
  for (int i = 0; i < 3; i++) r.at[i] = r.at[i] + v[i];
  p.reach(side, r);
}

// ---- the clips ------------------------------------------------------------------------------------------------------------

ClipDef faint() {
  constexpr double GIVES = 1.25;
  const Curve brow = curve({{0, 0}, {0.15, 0}, {0.65, 1}, {1.05, 1}, {1.45, 0}, {3.6, 0}});
  return {.label = "Faint", .group = "Feel", .duration = 3.6, .loop = false, .holds = true,
    .fn = [=](Pose& p, double t) {
      // a hand to the brow and a sway that gets wider; then the knees go. Nothing struck it: it sits down, and is no longer there to sit
      const double up = clamp(brow(t), 0, 1), sway = smoothstep(0.2, 1.1, t) * (1 - smoothstep(GIVES, GIVES + 0.5, t)), sx = sway * sin(t * 3.6), sz = sway * cos(t * 3.6);
      const double near_ = smoothstep(0, GIVES, t);
      if (t < GIVES) {
        stand(p);
        mixPose(p, [](Pose& q) { swoon(q, 0); }, near_);
      } else swoon(p, t - GIVES);
      p.hipsOffset.x += 0.028 * sx, p.hipsOffset.z += 0.02 * sz;
      p.q[Hips].multiply(rz(2.5 * sx)).multiply(rx(2 * sz)), p.q[Spine].multiply(rz(-3 * sx)), p.q[Head].multiply(rx(-20 * up)).multiply(rz(6 * sx));
      p.reachOver(R, {.at = {0.02, 0.105, 0.085}, .space = "mouth", .elbow = {0.9, -0.5, 0.2}, .roll = 60, .mix = up});
    }};
}
ClipDef faintWalk() {
  const auto at = legs(weakOf());
  const double D = PACES * weakOf().time, SPOT = at(1).foot(0)[1] - 0.03;
  const Goes w = W();
  const Curve runs = curve({{w.goes, 0}, {w.goes + 0.16, 0.13}, {w.goes + 0.4, SPOT + 0.02}, {9, SPOT + 0.02}});
  return {.label = "Faint out of a weak walk", .group = "Fight", .duration = 3.9, .loop = false, .holds = true, .speed = weakOf().speed, .travels = w.goes, .fine = true,
    .fn = [=](Pose& p, double t) {
      // the head goes in the last stride; the foot that should be the next stops beside the other, and there is nothing over it any more
      const double gone = smoothstep(0.35, w.goes, t), over = smoothstep(w.goes - 0.06, w.goes + 0.34, t), s = max(0.0, t - w.gives);
      weakly(p, min(t, w.goes) / D);
      p.q[Head].multiply(rx(12 * gone)), p.q[Spine].multiply(rx(6 * gone));
      const double x = p.hipsOffset.x, y = p.hipsOffset.y;
      const auto [r, high] = stepped(t, w.goes, w.joins, 0.02);
      if (t > w.goes - 0.06) {
        mixPose(p, [&](Pose& q) { swoon(q, s, SPOT); }, over);
        p.hipsOffset.x = lerp(x, swooning().x(s), over), p.hipsOffset.y = lerp(y, swooning().y(s), over);
        p.hipsOffset.z = lerp(runs(t), swooning().z(s) + SPOT, smoothstep(w.goes + 0.1, w.goes + 0.5, t));
      }
      if (t > w.goes && t < w.goes + 0.5) {
        const V3 from = at(paceOf(p.manner)).foot(0.5);
        const double own = smoothstep(w.joins, w.joins + 0.2, t);
        p.foot(R, footMix({.x = -0.07, .y = high, .z = lerp(from[1], SPOT - 0.02, r), .pitch = lerp(from[2], 10, r), .yaw = 12}, FootPose(p.footR), own));
      }
    }, .body = 0};
}
ClipDef weakStand() {
  const Curve give = curve({{0, 0}, {3.0, 0}, {3.35, 1}, {3.6, 0.8}, {4.5, 0}, {7, 0}}), lift = curve({{0, 0}, {0.8, 0.1}, {1.7, 1}, {2.4, 0.8}, {3.2, -0.2}, {4.8, 0.5}, {5.8, 0}, {7, 0}}), sway = curve({{0, 0}, {1.2, 0.8}, {2.8, -0.4}, {3.7, 0.3}, {5.3, -0.9}, {7, 0}}, true);
  return {.label = "Weak: stand", .group = "Fight", .duration = 7, .loop = true,
    .fn = [=](Pose& p, double t, double u) {
      const double g = give(t), e = lift(t), s = sway(t), l = sway(t - 0.3);
      weak(p, breath(u, 4) - breath(0, 4), g);
      p.hipsOffset.x += 0.018 * s, p.hipsOffset.z += 0.012 * l;
      p.q[Hips].multiply(rz(1.6 * s)), p.q[Spine].multiply(rz(2 * l));
      // the head is lifted, as heavy as it is, and sinks again
      p.q[Head].multiply(rx(-20 * e)).multiply(rz(4 * l)).multiply(ry(8 * e * l));
    }};
}
ClipDef hurtStand() {
  const auto look = looks(8, {{0.9, 26, 2}, {2.6, -18, 0}, {4.4, 6, -14}, {5.8, 0, 0}});
  const auto weight = shifts(8, {{1.6, 0.5}, {4.6, -0.3}});
  return {.label = "Hurt: stand", .group = "Fight", .duration = 8, .loop = true,
    .fn = [=](Pose& p, double t, double u) {
      const Shift w = weight(u);
      const double b = breath(u, 4) - breath(0, 4), pang = pulse(t, 4.0, 4.3, 4.7, 5.8);
      p.hips(0, -0.045, -0.015, 7 + 2 * pang, 8, 0);
      p.spine(14 - 1.6 * b + 6 * pang, 4, 6 + 3 * pang);
      p.head(-9 + 0.8 * b + 4 * pang, -10, -4);
      shiftWith(p, w);
      nursed(p);
      p.arm(R, {.raise = -70, .swing = 6, .twist = -6, .elbow = 34 + 12 * pang, .shrug = 3 + 4 * pang}).fingers(R, 0.45 + 0.3 * pang);
      p.foot(L, {.x = 0.075, .z = 0.06, .yaw = 14}).foot(R, {.x = -0.08, .z = -0.07, .yaw = 26});
      lookWith(p, look(u), 0.18, 0);
    }};
}
ClipDef hurtWalk() {
  const PoseFn walk = going(hurtOf());
  const auto at = legs(hurtOf());
  return {.label = "Hurt: walk", .group = "Move", .duration = hurtOf().time, .loop = true, .speed = hurtOf().speed, .paced = true, .fine = true,
    .fn = [=](Pose& p, double t, double u) {
      const double a = u * TAU, jar = pulse(u, 0, 0.12, 0.2, 0.44);
      const HipsAt h = at(paceOf(p.manner)).hips(u);
      walk(p, t, u);
      p.spine(15 + 3 * jar, -h.yaw + 4 + 4 * cos(a - 0.3), -h.roll + 6 + 2 * jar);
      p.head(-10 + 2 * jar, -4 - 2 * cos(a - 0.3), -4);
      nursed(p);
      p.arm(R, {.raise = -70, .swing = 4 - 13 * cos(a - 0.5), .twist = -6, .elbow = 34, .shrug = 3}).fingers(R, 0.5);
    }, .body = 0};
}
ClipDef holdSide() {
  const auto look = looks(6, {{1.0, 12, -26}, {2.6, 0, 0}});
  const auto weight = shifts(6, {{3.4, 0.4}});
  return {.label = "A hand held to the side", .group = "Fight", .duration = 6, .loop = true,
    .fn = [=](Pose& p, double t, double u) {
      const double b = breath(u, 3) - breath(0, 3), press = pulse(t, 0.9, 1.3, 2.0, 2.8);
      stand(p);
      p.spine(5 - 1.2 * b + 3 * press, 0, 4 + 3 * press);
      p.head(3, 0, -3);
      shiftWith(p, weight(u));
      p.arm(L, rest({.shrug = 4 + 3 * press, .wrist = V3{4, 0, 0}}));
      p.reach(L, {.at = {0.165, -0.1, 0.1 - 0.004 * press}, .space = "body", .elbow = {1, -0.5, -0.7}, .roll = -70});
      p.fingers(L, 0.16);
      lookWith(p, look(u), 0.15, 0);
    }};
}
ClipDef hungryIdle() {
  const auto look = looks(8, {{0.5, 22, 2}, {2.2, 4, -30}, {4.6, -16, 4}, {6.6, 0, 0}});
  const auto weight = shifts(8, {{1.2, 0.5}, {5.2, -0.5}});
  return {.label = "Hungry: a hand to the belly", .group = "Feel", .duration = 8, .loop = true,
    .fn = [=](Pose& p, double t, double u) {
      // it makes itself heard: the hand goes there, rubs round twice, and is taken away again
      const double on = pulse(t, 1.7, 2.35, 4.2, 5.0), rub = pulse(t, 2.4, 2.7, 3.8, 4.2), a = TAU * 1.3 * (t - 2.4), b = breath(u, 3) - breath(0, 3);
      stand(p);
      p.spine(3 - 1.6 * b + 7 * on, 0, 2 * on);
      p.head(2 + 6 * on, 0, 0);
      shiftWith(p, weight(u));
      p.arm(R, rest({.shrug = 2 * on}));
      p.reach(R, {.at = {0.02 + 0.045 * rub * sin(a), 0.13 + 0.03 * rub * cos(a), 0.165}, .space = "hips", .elbow = {1, -0.5, -0.4}, .roll = -78, .mix = on});
      p.fingers(R, lerp(0.45, 0.14, on));
      lookWith(p, look(u), 0.18, 0);
    }};
}
/** The same beginnings as the casts that come, and nothing at the end of them. */
ClipDef castFails() {
  const Curve go = curve({{0, 0}, {0.13, 0.24}, {0.17, 0.25}, {0.36, 0.02}, {0.5, 0}}), nod = curve({{0, 0}, {0.16, 0}, {0.32, 1}, {0.5, 0}});
  return {.label = "A cast that does not come", .group = "Ranged", .duration = 0.5, .loop = false,
    .fn = [=, begin = PARTS().at("CastReady").fn](Pose& p, double t) { begin(p, max(0.0, go(t)), 0), p.q[Head].multiply(rx(9 * nod(t))), p.q[Spine].multiply(rx(4 * nod(t))); }, .body = 0};
}
ClipDef castStaffFails() {
  const Curve nod = curve({{0, 0}, {0.16, 0}, {0.32, 1}, {0.5, 0}}), go = curve({{0, 0}, {0.14, 0.2}, {0.18, 0.2}, {0.38, 0.02}, {0.5, 0}});
  return {.label = "A cast with a staff that does not come", .group = "Ranged", .duration = 0.5, .loop = false, .sized = true,
    .fn = [=, begin = PARTS().at("CastStaffReady").fn](Pose& p, double t) { begin(p, max(0.0, go(t)), 0), stand(p), p.hipsOffset.x = 0, p.q[Head].multiply(rx(9 * nod(t))), p.q[Spine].multiply(rx(4 * nod(t))); }, .body = 0};
}
/** How much it hurts the one who is bound, `t` seconds into 4.8. */
double hurting(double t) { return pulse(t, 0.7, 0.95, 1.2, 1.9) + 0.7 * pulse(t, 3.0, 3.2, 3.5, 4.2); }

}  // namespace

const Named<ClipDef>& WEAKNESS() {
  static const Named<ClipDef> defs = [] {
    const List<ClipOther> lies{{"LieStill", MENDED.left, MENDED.ahead, MENDED.yaw}, {"Fallen", MENDED.left, MENDED.ahead, MENDED.yaw}};
    Named<ClipDef> all{
      {"Faint", faint()},
      {"Fainted", {.label = "Fainted: lies there", .group = "Fight", .duration = 6, .loop = true, .fn = [](Pose& p, double, double u) { swoon(p, SWOON_ENDS, 0, breath(u, 2) - breath(0, 2)); }}},
      {"FaintWalk", faintWalk()},
      {"RiseWeak", {.label = "Get up weakly, by hands and knees", .group = "Fight", .duration = U.all, .loop = false, .fn = [](Pose& p, double t) { rises(p, t); }, .body = 0}},
      {"WeakStand", weakStand()},
      {"WeakWalk", {.label = "Weak: walk", .group = "Move", .duration = PACES * weakOf().time, .loop = true, .speed = weakOf().speed, .paced = true, .fine = true, .fn = [](Pose& p, double, double u) { weakly(p, u); }, .body = 0}},
      {"HurtStand", hurtStand()},
      {"HurtWalk", hurtWalk()},
      {"HoldStiff", {.label = "The upper body held stiff", .group = "Fight", .duration = 2, .loop = true, .fn = [](Pose& p, double, double u) {
        // nothing above the hips is let swing: the elbows shut on the ribs, the shoulders up, short breaths on top
        const double b = breath(u, 3) - breath(0, 3);
        stand(p);
        p.spine(5 - 0.8 * b, 0, 4);
        p.head(-3 + 0.5 * b, 0, -4);
        nursed(p, 1, -0.02);
        p.arm(R, {.raise = -78, .swing = 2, .twist = 10, .elbow = 74, .shrug = 9 + b});
        p.fingers(R, 0.8);
      }, .body = 0}},
      {"HoldSide", holdSide()},
      {"HungryIdle", hungryIdle()},
      {"CastFails", castFails()},
      {"CastStaffFails", castStaffFails()},
    };
    all.take(binding("BandageArm", "Bandage the own arm", bindArm));
    all.take(binding("BandageSide", "Bandage the own side", bindSide));
    all.take(binding("BandageThigh", "Bandage the own thigh", bindThigh, true));
    all.take({
      {"TendHold", {.label = "Bandage one who lies there", .group = "Act", .duration = TEND, .loop = true, .with = lies, .sized = true, .fn = [](Pose& p, double, double u) {
        const auto [r, l, bow] = workingAt(u);
        mends(p, 1, 1, 1), knelt(p, 1, 1);
        p.q[Chest].multiply(rx(-3 * bow)).multiply(ry(-3 * sin(2 * TAU * u))), p.q[Head].multiply(rx(3 * bow));
        add(p, R, r), add(p, L, l), p.fingers(R, lerp(0.1, 0.6, bow)).fingers(L, 0.1);
      }, .body = 0}},
      {"StitchHold", {.label = "Stitch the wound of one who lies there", .group = "Act", .duration = STITCH, .loop = true, .with = lies, .sized = true, .fn = [](Pose& p, double t) {
        static const Curve thread = curve({{0, 0}, {0.1, -0.1}, {0.2, 0}, {0.5, 0.9}, {0.62, 0.9}, {0.9, 0}, {1.02, -0.1}, {1.12, 0}, {1.44, 1}, {1.56, 1}, {1.8, 0}, {1.92, -0.1}, {2.02, 0}, {2.3, 0.78}, {2.42, 0.78}, {2.7, 0}, {2.82, -0.1}, {2.92, 0}, {3.2, 0.7}, {3.34, 0.7}, {STITCH, 0}}, true);
        const double d = thread(t), out = max(0.0, d);
        mends(p, 1, 1, 1), knelt(p, 1, 1);
        p.q[Chest].multiply(rx(-4 * out)).multiply(ry(-4 * out)), p.q[Head].multiply(ry(-3 * out));
        add(p, R, {0.13 * out, 0.012 + 0.2 * out + 0.12 * min(0.0, d), -0.1 * out}), p.fingers(R, 0.6).fingers(L, 0.1);
      }, .body = 0}},
      {"TendStandHold", {.label = "Bandage one who stands", .group = "Act", .duration = TEND, .loop = true, .with = {{"HoldStill", 0, STOOD, 180}, {"Idle", 0, STOOD, 180}}, .sized = true, .fn = [](Pose& p, double, double u) {
        const auto [r, l, bow] = workingAt(u);
        lays(p, 1);
        p.q[Chest].multiply(ry(-4 * sin(2 * TAU * u)));
        add(p, R, {r[0], r[1], -0.4 * r[2]}), add(p, L, {l[0] + 0.03 * bow, 0.03 * bow, -0.02 * bow}), p.fingers(R, lerp(0.12, 0.6, bow)).fingers(L, lerp(0.12, 0.4, bow));
      }, .body = 0}},
      {"LieStill", {.label = "Lie still while a wound is bound", .group = "Act", .duration = TEND * 2, .loop = true, .with = {{"TendHold", MENDS.left, MENDS.ahead, MENDS.yaw}, {"StitchHold", MENDS.left, MENDS.ahead, MENDS.yaw}}, .fn = [](Pose& p, double t, double u) {
        // on the back; it hurts twice, and is borne: a fist, the chin up, a heel that digs
        const double w = hurting(t);
        onBack(p, 0.7 * (breath(u, 3) - breath(0, 3)), 0, 28 - 40 * w);
        p.q[Head].multiply(rx(-9 * w)), p.q[Spine].multiply(rx(-3 * w));
        p.fingers(L, 0.3 + 0.6 * w).fingers(R, 0.3 + 0.6 * w);
        p.foot(R, {.x = -0.13, .z = 0.5 - 0.02 * w, .pitch = -46 + 10 * w, .yaw = 42});
      }}},
      {"HoldStill", {.label = "Stand still while a wound is bound", .group = "Act", .duration = TEND * 2, .loop = true, .with = {{"TendStandHold", 0, STOOD, 180}}, .fn = [](Pose& p, double t, double u) {
        // the arms held off the body for the cloth to go under them, the face turned away from it
        const double w = hurting(t), b = breath(u, 3) - breath(0, 3);
        stand(p);
        p.hips(0, -0.034, -0.01 * w, 0, 0, 0);
        p.spine(-2 - 1.4 * b - 2 * w, 0, 0);
        p.head(-3 - 6 * w, 24 + 8 * w, 0);
        p.arm(L, {.raise = -44 + b, .swing = -10, .twist = -6, .elbow = 26, .shrug = 3 + 5 * w}).arm(R, {.raise = -47 + b, .swing = -8, .twist = -6, .elbow = 30, .shrug = 3 + 5 * w});
        p.fingers(both, 0.35 + 0.5 * w);
      }}},
    });
    return all;
  }();
  return defs;
}
const Named<List<ClipMark>>& WEAKNESS_MARKS() {
  const auto l = [](double t) { return ClipMark{t, "step", LeftFoot}; };
  const auto r = [](double t) { return ClipMark{t, "step", RightFoot}; };
  const auto falls = [](double t) { return ClipMark{t, "land", Hips}; };
  const auto onL = [](double t) { return ClipMark{t, "reach", LeftHand}; };
  const auto onR = [](double t) { return ClipMark{t, "reach", RightHand}; };
  const auto awayR = [](double t) { return ClipMark{t, "release", RightHand}; };
  // (the left foot lands as a stride begins, the right one half a stride on)
  const auto paces = [](int n, double time) {
    List<ClipMark> all;
    for (int i = 0; i < 2 * n; i++) all.push_back({(i * time) / 2, "step", i % 2 ? RightFoot : LeftFoot});
    return all;
  };
  static const Named<List<ClipMark>> all{
    {"Faint", {falls(1.25 + S.sat), falls(1.25 + S.on)}},
    {"FaintWalk", {l(0), r(weakOf().time / 2), l(W().goes), r(W().joins), falls(W().gives + S.sat), falls(W().gives + S.on)}},
    {"RiseWeak", {onL(U.hands), onR(U.hands), l(1.14), r(U.set), r(U.back)}},
    {"WeakWalk", paces(PACES, weakOf().time)}, {"HurtWalk", paces(1, hurtOf().time)},
    {"BandageArmReady", {onR(0.5)}}, {"BandageArmEnd", {awayR(0.4)}},
    {"BandageSideReady", {onL(0.5), onR(0.5)}}, {"BandageSideEnd", {awayR(0.4)}},
    {"BandageThighReady", {r(0.42), onL(0.5), onR(0.5)}}, {"BandageThighEnd", {awayR(0.4), r(0.82)}},
  };
  return all;
}

}  // namespace fx::anim
