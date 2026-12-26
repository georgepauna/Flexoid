#include "yielding.h"

#include "../core/math.h"
#include "going.h"
#include "handle.h"
#include "living.h"
#include "story.h"
#include "weight.h"

namespace fx::anim {
namespace {

/** Where the feet are of somebody on both knees with the toes tucked under (`KneelBoth`), in leg lengths; the other foot the other way. */
constexpr struct { double x = 0.085, z = -0.65, pitch = 75, yaw = -3; } KNELT;
constexpr double DOWN = -0.5;
void knelt(Pose& p) {
  for (const Hand side : {L, R}) p.foot(side, {.x = side == L ? KNELT.x : -KNELT.x, .z = KNELT.z, .pitch = KNELT.pitch, .yaw = KNELT.yaw});
}

/** The times of the giving up: what was held let go, the knees on the ground, the hands up. */
constexpr struct { double drop = 0.22, one = 0.72, two = 1.02, up = 1.3, all = 1.6; } Y;
/** The times of the binding, the same for both: the hands taken, held together, the cord drawn tight, done. */
constexpr struct { double take = 0.95, met = 1.45, from = 1.6, to = 2.8, tight = 3.1, off = 3.3, all = 4.4; } B;
/** Where the one who binds stands: behind, astride the calves. Metres at 1.75 m. */
constexpr double BEHIND = 0.56;
/** Where the bound wrists are from the one who kneels, on a body of the usual size: up and ahead (metres). On others they are up to 9 cm higher or lower. */
constexpr struct { double up = 0.585, ahead = -0.145; } WRISTS;

/** Where the raised hands are, from the chest: out past the shoulders and clear of the head. */
constexpr V3 up(Hand side) { return side == L ? V3{0.35, 0.29, 0.13} : V3{0.33, 0.32, 0.13}; }
constexpr double roll(Hand side) { return side == L ? -78 : -84; }

/** Hands up beside the head, kneeling: `b` the breath, `low` 0..1 sunk down with the elbows let fall, `shake` a tremble. */
void surrendered(Pose& p, double b = 0, double low = 0, double shake = 0, double wide = 0) {
  p.hips(0, DOWN - 0.004 * b - 0.05 * low, 0.02 - 0.05 * low, 3 + 3 * low, 0, 0);
  p.spine(-2 - 1.8 * b + 13 * low, 0, 0);
  p.head(-3 + 0.8 * b + 15 * low, 0, 0);
  for (const Hand side : {L, R}) {
    const V3 to = up(side);
    p.arm(side, armWith(REST, {.shrug = 7 + 1.4 * b + 6 * low}));
    p.reach(side, {.at = {to[0] - 0.07 * low + 0.03 * wide, to[1] - 0.13 * low + 0.005 * b + 0.004 * shake, to[2] + 0.05 * low}, .space = "body", .elbow = {0.5, -1, 0}, .roll = roll(side)});
  }
  knelt(p);
  p.fingers(both, 0.08 + 0.12 * low);
}

/** Where a wrist is behind the back, one over the other, from the hips. */
V3 crossed(Hand side, double tug) { return side == L ? V3{-0.01, 0.03 + 0.01 * tug, -0.15} : V3{0.01, 0.055 - 0.01 * tug, -0.195}; }
/** Kneeling, the wrists crossed behind the back: as `Captive` has them. */
void bound(Pose& p, double b = 0, double tug = 0) {
  p.hips(0, DOWN - 0.004 * b, 0.02 + 0.008 * tug, 3, 0, 0);
  p.spine(5 - 1.7 * b - 5 * tug, -3 * tug, 0);
  p.head(13 + 1.2 * b + 4 * tug, 0, 0);
  p.arm(L, armWith(REST, {.shrug = 7 + b + 3 * tug})).arm(R, armWith(REST, {.shrug = 7 + b - 2 * tug}));
  for (const Hand side : {L, R}) p.reach(side, {.at = crossed(side, tug), .space = "hips", .elbow = {1, -0.25, -0.55}, .roll = 60});
  p.fingers(both, 0.75);
  knelt(p);
}

/** Up from both knees to a stand, `t` from 0 to 1.5: a foot set, the weight over it, the other brought up. The hips, the trunk and the feet. */
void rising(Pose& p, double t) {
  const double set = smoothstep(0.12, 0.5, t), over = pulse(t, 0.05, 0.4, 0.8, 1.3), up = smoothstep(0.55, 1.2, t), join = smoothstep(1.0, 1.36, t);
  p.hips(-0.05 * pulse(t, 0.02, 0.14, 0.4, 0.6) + 0.05 * pulse(t, 0.7, 0.95, 1.1, 1.4), lerp(DOWN, -0.03, up), lerp(0.02, 0, up) + 0.1 * over, 3 + 13 * over - 3 * join, 0, 0);
  p.spine(-2 + 12 * over + 4 * join, 0, 0);
  p.head(-3 - 8 * over + 4 * join, 0, 0);
  const double flat = smoothstep(1.0, 1.36, t);
  p.foot(L, {.x = lerp(KNELT.x, 0.07, set), .y = 0.11 * pulse(t, 0.1, 0.26, 0.34, 0.5) + hopOver((t - 1.32) / 0.24, 0.03), .z = lerp(KNELT.z, 0.2, set) - 0.18 * smoothstep(1.32, 1.56, t), .pitch = lerp(KNELT.pitch, 0, smoothstep(0.2, 0.5, t)), .yaw = lerp(-3, 16, set)});
  p.foot(R, {.x = -lerp(KNELT.x, 0.07, join), .y = 0.05 * pulse(t, 1.0, 1.12, 1.2, 1.36), .z = lerp(KNELT.z, -0.02, join), .pitch = lerp(KNELT.pitch, 0, flat), .yaw = lerp(-3, 16, join)});
}

// ---- giving up -------------------------------------------------------------------
ClipDef yield_() {
  const Curve hipY = curve({{0, -0.1}, {0.2, -0.09}, {0.45, -0.24}, {Y.one, -0.43}, {0.86, -0.46}, {Y.two, -0.51}, {1.16, -0.49}, {Y.all, -0.5}});
  return {.label = "Give up, onto the knees", .group = "Fight", .duration = Y.all, .loop = false, .holds = true,
    .fn = [=](Pose& p, double t) {
      // the hands open and what was in them falls; one knee, then the other; the hands come up as the weight arrives
      guardArmed(p);
      const double let = smoothstep(0.02, Y.drop, t), low = pulse(t, 0.05, 0.4, 0.7, Y.up), square = smoothstep(0.2, 0.95, t), rise = smoothstep(0.5, Y.up, t);
      p.hips(0.035 * pulse(t, 0.05, 0.25, 0.6, 0.95), hipY(t), 0.02 * square, lerp(6, 3, square) + 7 * low, -28 * (1 - square), 0);
      p.spine(lerp(10, -2, rise) + 6 * low, -10 * (1 - square), 0);
      p.head(lerp(4, -3, rise) + 2 * settle(t - Y.two, 2, 6), 34 * (1 - square), 0);
      for (const Hand side : {L, R}) {
        const bool left = side == L;
        const double mine = smoothstep(left ? 0.56 : 0.5, left ? Y.up + 0.06 : Y.up, t), out = pulse(t, 0.05, 0.36, 0.55, 1);
        const V3 from = left ? V3{0.1, 0.11, 0.38} : V3{0.12, -0.02, 0.26}, to = up(side);
        p.arm(side, armWith(REST, {.shrug = lerp(6, 7, mine)}));
        p.reach(side, {.at = {lerp(from[0], to[0], mine) + 0.17 * out, lerp(from[1], to[1], mine) - 0.1 * out, lerp(from[2], to[2], mine) + 0.06 * out}, .space = "body", .elbow = {lerp(left ? 0.3 : 0.4, 0.5, mine), -1, 0}, .roll = lerp(0, roll(side), smoothstep(0.05, 0.7, t))});
      }
      GripAim blade = *p.grips[R];
      blade.mix = 1 - let;
      p.grip(R, blade);
      p.fingers(both, lerp(1, 0.08, let));
      const auto [r, ry] = stepped(t, 0.16, Y.one - 0.16, 0.05);
      const auto [l, ly] = stepped(t, Y.one, Y.two, 0.05);
      p.foot(R, {.x = lerp(-0.06, -KNELT.x, r), .y = ry, .z = lerp(-0.24, KNELT.z, r), .pitch = lerp(16, KNELT.pitch, r), .yaw = lerp(50, -KNELT.yaw - 6, r)});
      p.foot(L, {.x = lerp(0.04, KNELT.x, l), .y = ly, .z = lerp(0.22, KNELT.z, l), .pitch = lerp(0, KNELT.pitch, l), .yaw = lerp(0, KNELT.yaw, l)});
    }};
}
ClipDef yieldHold() {
  // up at whoever stands there, down before them, aside to see who else there is
  const auto look = looks(10, {{0.8, 5, 13}, {3.1, -3, -9}, {5.0, 24, 2}, {6.4, 4, 11}, {8.8, 0, 0}});
  const auto weight = shifts(10, {{2.4, 0.35}, {7.2, -0.3}});
  const Curve tire = curve({{0, 0}, {4, 0.5}, {4.5, 0.55}, {5.1, 0}, {8, 0.35}, {8.6, 0}, {10, 0}});
  return {.label = "Given up, hands raised", .group = "Fight", .duration = 10, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const Shift w = weight(u);
      surrendered(p, breath(u, 4), 0.35 * tire(u * 10));
      p.hipsOffset.x += 0.02 * w.k;
      lookWith(p, look(u), 0.18, 0);
    }};
}
ClipDef yieldHard() {
  // upright, the hands no higher than they must be, the eyes on whoever stands there and off them only to size up the next
  const auto look = looks(10, {{0.6, 0, 10}, {4.2, -26, 4}, {5.5, 0, 12}, {9.2, 0, 8}});
  return {.label = "Given up, unbowed", .group = "Fight", .duration = 10, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double b = breath(u, 3);
      surrendered(p, b, 0, 0, 1);
      p.hips(0, DOWN + 0.004 - 0.003 * b, 0.02, 0, 0, 0);
      p.spine(-6 - 1.6 * b, 0, 0);
      p.head(-1 + 0.6 * b, 0, 0);
      for (const Hand side : {L, R}) p.reach(side, {.at = {0.3, (side == L ? 0.13 : 0.16) + 0.004 * b, 0.13}, .space = "body", .elbow = {0.7, -1, 0}, .roll = -78});
      lookWith(p, look(u), 0.1, 0);
    }};
}
ClipDef yieldAfraid() {
  // sunk down and small, the head between the arms; a glance up that is taken back at once, and a start at nothing
  const auto look = looks(9, {{1.2, 6, -4}, {3.4, -4, 22}, {4.1, 3, -8}, {6.6, -12, 6}, {7.3, 0, 0}});
  const Curve start = curve({{0, 0}, {4.02, 0}, {4.12, 1}, {4.4, 0.7}, {5.4, 0}, {9, 0}});
  return {.label = "Given up, afraid", .group = "Fight", .duration = 9, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double s = start(u * 9), t = u * 9, shake = sin(TAU * 7 * t) * (0.5 + 0.5 * s) * (0.6 + 0.4 * sin(TAU * u * 2));
      surrendered(p, breath(u, 6), 1 + 0.25 * s, shake);
      lookWith(p, look(u), 0.15, 0);
    }};
}

// ---- bound -----------------------------------------------------------------------
ClipDef yieldBound() {
  // the trunk, degrees to the left: after the right arm, then after the left
  const Curve shoulders = curve({{0, 0}, {0.12, 0}, {0.62, -7}, {1.08, 5}, {B.met, 0}, {B.all, 0}});
  return {.label = "Hands bound behind the back", .group = "Fight", .duration = B.all, .loop = false, .holds = true, .loops = V2{B.from, B.to}, .with = {{"BindHands", 0, -BEHIND, 0}}, .sized = true,
    .fn = [=](Pose& p, double t) {
      // one arm is brought down and round, then the other; a pull through the shoulders as the cord is drawn tight
      const double k = smoothstep(0.05, B.met, t), w = sin((TAU * (t - B.from)) / (B.to - B.from)) * pulse(t, B.met, B.from, B.to, B.to + 0.2), tug = 0.5 * w * w + pulse(t, B.to + 0.1, B.tight - 0.05, B.tight + 0.05, B.off + 0.15);
      surrendered(p);
      mixPose(p, [=](Pose& q) { bound(q, 0, tug); }, k);
      // the trunk goes with the arms, the shoulder of each back as it is brought round, and lets a breath go once it is done
      p.spine(lerp(-2, 5 - 5 * tug, k) + 4 * pulse(t, 0.1, 0.6, 0.9, B.met) - 1.7 * pulse(t, B.off, B.off + 0.4, B.off + 0.55, B.all), shoulders(t) - 3 * tug * k, 0);
      for (const Hand side : {L, R}) {
        // let down past the side with the elbow giving, and only then taken round behind the seat: one arm a moment after the other
        const double s = side == L ? 0.25 : 0, down = smoothstep(s, s + 0.55, t), back = smoothstep(s + 0.4, s + 1, t);
        p.arm(side, armWith(REST, {.swing = lerp(8, -26, back), .elbow = lerp(70, 34, down), .shrug = 7}));
        p.reach(side, {.at = up(side), .space = "body", .elbow = {0.5, -1, 0}, .roll = roll(side), .mix = 1 - down});
        p.reachOver(side, {.at = crossed(side, tug), .space = "hips", .elbow = {1, -0.25, -0.55}, .roll = 60, .mix = back});
      }
      p.fingers(both, lerp(0.08, 0.75, k));
    }, .body = 0};
}
ClipDef yieldKept() {
  const auto look = looks(9, {{0.8, 14, 14}, {2.6, 0, 0}, {5.6, -18, 6}, {7.2, 0, 0}});
  return {.label = "Kneeling, hands bound behind", .group = "Fight", .duration = 9, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      bound(p, breath(u, 4), pulse(u, 0.42, 0.45, 0.47, 0.53) + 0.7 * pulse(u, 0.53, 0.56, 0.58, 0.65));
      lookWith(p, look(u), 0.18, 0);
    }};
}
ClipDef bindHands() {
  // the weight over the foot that stays before the other is lifted: out astride, and in again
  const Curve sway = curve({{0, 0}, {0.16, -0.115}, {0.42, -0.115}, {0.76, 0.21}, {0.98, 0.22}, {1.4, 0}, {B.off - 0.3, 0}, {B.off + 0.08, -0.26}, {B.off + 0.36, -0.24}, {B.off + 0.72, 0.07}, {B.all - 0.16, 0.06}, {B.all, 0}});
  return {.label = "Bind the hands of somebody kneeling", .group = "Act", .duration = B.all, .loop = false, .loops = V2{B.from, B.to}, .with = {{"YieldBound", 0, BEHIND, 0}}, .sized = true,
    .fn = [=](Pose& p, double t) {
      // astride their calves, stooped over the wrists: they are brought together, the cord goes round and round and is drawn tight
      const double down = smoothstep(0.1, B.take + 0.1, t) * (1 - smoothstep(B.off, B.all - 0.05, t)), on = pulse(t, 0.25, B.take, B.off, B.all - 0.3), round = (TAU * 2 * (t - B.from)) / (B.to - B.from), wind = pulse(t, B.met, B.from, B.to, B.to + 0.15), tight = pulse(t, B.to + 0.1, B.tight - 0.05, B.tight + 0.05, B.off + 0.1);
      stand(p);
      p.hips(sway(t), -0.03 - (0.25 + 0.6 * (p.size - 1)) * down, -0.14 * down, 2 + 27 * down, 0, 0);
      p.spine(24 * down - 6 * tight, 3 * wind * sin(round), 0);
      p.head(12 * down, 0, 0);
      const double met = smoothstep(B.take, B.met, t), z = (BEHIND + WRISTS.ahead) / p.size, y = WRISTS.up / p.size;
      for (const Hand side : {L, R}) {
        const double goes = side == L ? 0 : wind;
        p.arm(side, REST);
        p.reach(side, {.at = {lerp(0.22, 0.06, met) + goes * 0.05 * (1 - cos(round)) * 0.5 + 0.06 * tight, y + goes * 0.05 * sin(round) + 0.02 * tight, z - goes * 0.04 * (1 - cos(round))}, .space = "world", .elbow = {1, -0.4, -0.3}, .roll = -40, .mix = on});
      }
      p.fingers(both, lerp(0.4, 0.8, on));
      const auto [l, ly] = stepped(t, 0.18, 0.44, 0.05);
      const auto [r, ry] = stepped(t, 0.74, 1.0, 0.05);
      const auto [bl, bly] = stepped(t, B.off + 0.12, B.off + 0.38, 0.04);
      const auto [br, bry] = stepped(t, B.off + 0.7, B.all - 0.14, 0.04);
      p.foot(L, {.x = 0.07 + 0.13 * (l - bl), .y = ly + bly, .z = 0.02 + 0.05 * (l - bl), .yaw = 18});
      p.foot(R, {.x = -0.07 - 0.13 * (r - br), .y = ry + bry, .z = -0.02 - 0.05 * (r - br), .yaw = 18});
    }, .body = 0};
}

ClipDef yieldRise() {
  return {.label = "Up again, hands open", .group = "Fight", .duration = 1.7, .loop = false,
    .fn = [](Pose& p, double t) {
      surrendered(p);
      rising(p, t);
      const double low = smoothstep(0.75, 1.6, t);
      for (const Hand side : {L, R}) {
        const V3 from = up(side);
        p.arm(side, armWith(REST, {.shrug = lerp(7, 2, low)}));
        p.reach(side, {.at = {lerp(from[0], 0.27, low), lerp(from[1], -0.15, low), lerp(from[2], 0.24, low)}, .space = "body", .elbow = {0.6, -1, -0.2 * low}, .roll = lerp(roll(side), -95, low)});
      }
      p.fingers(both, lerp(0.08, 0.14, low));
    }};
}

// ---- running away ----------------------------------------------------------------
Going flee() {
  Going g = goingAt(Way::run, 4.6);
  // thrown further forward than a runner is, the arms wild and wide with the hands open
  g.lean = {g.lean[0] + 4, g.lean[1] + 7};
  g.arm = {g.arm[0] + 16, g.arm[1] - 8};
  g.elbow = {g.elbow[0] - 14, g.elbow[1] - 22};
  g.off = g.off + 17, g.inward = g.inward - 8, g.turn[1] = g.turn[1] * 1.35, g.curl = 0.12;
  return g;
}
/** The strides of one round of the flight: a look back is taken once in it. */
constexpr double STRIDES = 6;
ClipDef fleeRun() {
  const Going g = flee();
  const PoseFn run = going(g);
  const Curve back = curve({{0, 0}, {2.1, 0}, {2.7, 1}, {3.45, 1}, {4.05, 0}, {STRIDES, 0}});
  return {.label = "Run for your life", .group = "Move", .duration = STRIDES * g.time, .loop = true, .speed = g.speed, .paced = true, .fine = true,
    .fn = [=](Pose& p, double t, double u) {
      const double s = u * STRIDES, k = back(s);
      run(p, t, fmod(s, 1));
      // over the left shoulder: the chest opens to it, the chin comes up on the shoulder, and the legs run on without it
      const Quat hips = p.q[Hips];
      lookWith(p, {.yaw = 92 * k, .up = -4 * k, .chest = 92 * k, .hips = 0}, 0.22, 0);
      p.q[Hips] = hips;
    }};
}

/** A place on the ground as a figure has it that has turned `deg` to its left since. */
V2 since(double deg, double x, double z) {
  const double c = cos(deg * DEG), s = sin(deg * DEG);
  return {x * c - z * s, x * s + z * c};
}
constexpr double HIP = 0.1;
constexpr struct { double held = 0.1, all = 1.6; } C;
ClipDef fleeCaught() {
  // the shoulders are stopped and the legs run on from under them; then round on the left foot, the hands coming up
  const Curve own = curve({{0, 0}, {0.26, 4}, {0.46, 26}, {0.78, 108}, {1.02, 162}, {1.22, 181}, {C.all, 180}}), jerk = curve({{0, 0}, {C.held, 1}, {0.24, 0.85}, {0.5, 0}, {C.all, 0}});
  // (over the left foot while the right goes round, over the right one while the left follows)
  const Curve overX = curve({{0, 0}, {0.4, 0}, {0.62, 0.04}, {0.8, 0.05}, {0.98, 0.13}, {1.12, 0.13}, {1.4, 0}, {C.all, 0}}), overZ = curve({{0, 0}, {0.13, 0.08}, {0.34, -0.11}, {0.46, -0.08}, {0.62, 0.04}, {0.8, 0.06}, {0.98, 0.2}, {1.12, 0.19}, {1.4, 0}, {C.all, 0}});
  return {.label = "Caught as they run", .group = "Fight", .duration = C.all, .loop = false, .turn = 180,
    .fn = [=](Pose& p, double t) {
      const double gone = (180 * t) / C.all, yaw = own(t) - gone, j = clamp(jerk(t), 0, 1), up = smoothstep(0.4, 1.0, t), late = own(t - 0.06) - own(t);
      // places on the ground where it was caught: the left foot thrown out ahead, the right one behind; the right goes round it
      const auto step = [&](const V3& from, const V3& to, double a, double b) -> FootPose {
        const auto [k, y] = stepped(t, a, b, 0.07);
        const auto [x, z] = since(gone, lerp(from[0], to[0], k), lerp(from[1], to[1], k));
        return {.x = x, .y = y, .z = z, .yaw = lerp(from[2], to[2], k) - gone};
      };
      // (at the end, turned right round, the left foot leads as it does in the guard; a foot's own yaw is outward, so the right one's is the other way)
      FootPose l = t < 0.85 ? step({0.12, 0.34, 10}, {0.03, 0.05, 70}, 0.3, 0.52) : step({0.03, 0.05, 70}, {-0.14, -0.22, 180}, 0.94, 1.2);
      FootPose r = step({-0.12, -0.3, 0}, {0.16, 0.24, 148}, 0.56, 0.92);
      const auto [hx, hz] = since(gone, overX(t), overZ(t));
      p.hips(hx, -0.07 - 0.1 * pulse(t, 0.05, 0.26, 0.5, 0.9), hz, lerp(14, 5, smoothstep(0, 0.6, t)) - 22 * j, yaw - 14 * up, 0);
      p.spine(lerp(14, 6, smoothstep(0, 0.6, t)) - 30 * j, 0.8 * late, 0);
      p.head(16 * j - 6, 26 * pulse(t, 0.24, 0.42, 0.7, 1.05) + 14 * up, 0);
      for (const Hand side : {L, R}) {
        const bool left = side == L;
        p.arm(side, {.raise = lerp(-56, -28, j), .swing = lerp(left ? 34 : -30, 30, j), .twist = 0, .elbow = lerp(70, 40, j), .shrug = 8});
        p.reach(side, {.at = {left ? 0.17 : 0.18, left ? 0.12 : 0.08, left ? 0.36 : 0.32}, .space = "body", .elbow = {0.6, -1, 0}, .roll = -70, .mix = up});
      }
      p.fingers(both, 0.1);
      l.x = l.x - HIP, l.pitch = -14 * pulse(t, -0.1, 0, 0.12, 0.3);
      r.x = r.x + HIP, r.yaw = -r.yaw, r.pitch = 40 * pulse(t, -0.1, 0, 0.5, 0.8);
      p.foot(L, l).foot(R, r);
    }};
}

}  // namespace

const Named<ClipDef>& YIELDING() {
  static const Named<ClipDef> defs{
    {"Yield", yield_()}, {"YieldHold", yieldHold()}, {"YieldHard", yieldHard()}, {"YieldAfraid", yieldAfraid()},
    {"YieldBound", yieldBound()}, {"YieldKept", yieldKept()}, {"BindHands", bindHands()}, {"YieldRise", yieldRise()},
    {"FleeRun", fleeRun()}, {"FleeCaught", fleeCaught()},
  };
  return defs;
}

/** The left foot lands as a stride begins, the right one half a stride on. */
static List<ClipMark> fleeSteps() {
  List<ClipMark> steps;
  for (int i = 0; i < 2 * STRIDES; i++) steps.push_back({(i * flee().time) / 2, "step", i % 2 ? RightFoot : LeftFoot});
  return steps;
}
const Named<List<ClipMark>>& YIELDING_MARKS() {
  static const Named<List<ClipMark>> all{
    {"Yield", {{Y.drop, "release", RightHand}, {Y.drop, "release", LeftHand}, {Y.one - 0.16, "step", RightFoot}, {Y.one, "land", RightLowerLeg}, {Y.two, "land", LeftLowerLeg}}},
    {"YieldBound", {{B.take, "struck", RightHand}, {B.off, "release", RightHand}}},
    {"BindHands", {{0.44, "step", LeftFoot}, {B.take, "reach", LeftHand}, {B.take, "reach", RightHand}, {1, "step", RightFoot}, {B.off, "release", LeftHand}, {B.off, "release", RightHand}, {B.off + 0.38, "step", LeftFoot}, {B.all - 0.14, "step", RightFoot}}},
    {"YieldRise", {{0.5, "step", LeftFoot}, {1.36, "step", RightFoot}}},
    {"FleeRun", fleeSteps()},
    {"FleeCaught", {{C.held, "struck", Chest}, {0.52, "step", LeftFoot}, {0.92, "step", RightFoot}, {1.2, "step", LeftFoot}}},
  };
  return all;
}

}  // namespace fx::anim
