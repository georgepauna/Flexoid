#include "ahead.h"

#include "../core/math.h"
#include "living.h"
#include "story.h"
#include "strikes.h"

namespace fx::anim {
namespace {

using blows::fights;
using blows::from;
using blows::next;

Moved CUT() {
  return next(from(LOW_BLADE), {
    .hips = {{0.17, -0.01, -0.055, -0.02, 2, -7}, {0.36, 0, -0.085, 0.03, 4, 5}, {0.5, 0, -0.085, 0.035, 4, 7}, {0.9, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.18, -2, -32, 4}, {0.35, 8, 6, -3}, {0.47, 11, 26, -5}, {0.58, 9, 24, -4}, {0.9, 2, 0, 1}},
    .arm = {
      {0.1, {-0.42, -0.05, 0.05}, {-0.6, 0.7, 0.35}, {-0.2, -0.5, 0.84}, V3{-0.9, -0.6, -0.5}},
      {0.2, {-0.38, 0.26, -0.05}, {-0.22, 0.7, -0.68}, {-0.1, 0.68, 0.72}, V3{-0.9, -0.4, -0.4}},
      {0.28, {-0.25, 0.27, 0.34}, {-0.1, 0.95, 0.3}, {0.2, -0.25, 0.95}, V3{-0.8, -0.6, -0.1}},
      {0.34, {-0.08, 0.02, 0.6}, {0, 0.52, 0.85}, {0.3, -0.82, 0.5}, V3{-0.5, -1, 0}},
      {0.42, {0.14, -0.17, 0.48}, {0.45, 0.12, 0.88}, {0.3, -0.95, -0.02}},
      {0.55, {0.23, -0.27, 0.32}, {0.72, -0.1, 0.68}, {0.1, -0.98, -0.2}, V3{-0.4, -1, 0.1}},
      {0.73, {-0.08, -0.35, 0.26}, {0.3, -0.25, 0.92}, {0, -0.96, -0.26}},
      {0.9, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow},
    },
    .free = {{0.18, -50, 22, 52, 0, 3}, {0.4, -46, -30, 48, 0, 2}, {0.56, -46, -34, 48, 0, 2}, {0.9, -68, -5, 26, -8, 0}},
  });
}
Moved HEW() {
  return next(from(SHOULDERED), {
    .hips = {{0.24, -0.01, -0.045, -0.02, -1, -5}, {0.44, 0, -0.1, 0.03, 5, 2}, {0.56, 0, -0.115, 0.035, 6, 3}, {1.05, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.23, -9, -24, 3}, {0.33, -7, -18, 2}, {0.45, 12, 6, 0}, {0.56, 20, 12, -1}, {0.7, 17, 10, -1}, {0.9, 6, 0, 1}, {1.05, 2, 0, 1}},
    .arm = {
      {0.21, {-0.1, 0.36, 0.14}, {-0.14, 0.5, -0.86}, {0, 0.86, 0.5}, V3{-1, -0.2, -0.1}},
      {0.31, {-0.06, 0.38, 0.26}, {-0.04, 0.8, -0.6}, {0, 0.6, 0.8}, V3{-1, -0.3, 0}},
      {0.38, {-0.02, 0.2, 0.5}, {0, 0.86, 0.5}, {0.02, -0.5, 0.86}, V3{-1, -0.5, 0}},
      {0.44, {-0.01, -0.05, 0.51}, {0, 0.52, 0.85}, {0.02, -0.85, 0.52}, V3{-0.9, -0.8, 0}},
      {0.53, {0, -0.27, 0.4}, {0.03, 0.16, 0.98}, {0, -0.98, 0.16}},
      {0.67, {0, -0.27, 0.39}, {0.03, 0.2, 0.98}, {0, -0.98, 0.2}},
      {0.87, {-0.06, -0.06, 0.38}, {-0.14, 0.9, 0.42}, {-0.02, -0.42, 0.9}, V3{-0.8, -1, -0.2}},
      {1.05, SHOULDERED.fist, SHOULDERED.blade, SHOULDERED.edge, SHOULDERED.elbow},
    },
  });
}
Moved POLE() {
  return next(from(UPRIGHT, 28), {
    .hips = {{0.2, -0.01, -0.045, -0.02, 0, -6}, {0.4, 0, -0.09, 0.03, 4, 4}, {0.52, 0, -0.1, 0.035, 5, 6}, {1, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.2, -6, -28, 3}, {0.39, 10, 6, 0}, {0.5, 14, 22, -2}, {0.64, 12, 19, -2}, {1, 2, 0, 1}},
    .arm = {
      {0.17, {-0.25, 0.01, 0.3}, {0.05, 1, -0.06}, {-0.4, 0.12, 0.9}, V3{-0.9, -0.8, -0.2}},
      {0.27, {-0.2, 0.08, 0.33}, {0.03, 0.99, -0.12}, {0, 0.12, 0.99}, V3{-1, -0.6, -0.3}},
      {0.33, {-0.19, 0.01, 0.25}, {0.03, 0.78, 0.62}, {0, -0.62, 0.78}, V3{-0.8, -0.7, -0.5}},
      {0.39, {-0.18, -0.12, 0.12}, {0.09, 0.34, 0.94}, {0, -0.94, 0.34}, V3{-0.7, -0.8, -0.6}},
      {0.49, {-0.18, -0.16, 0.12}, {0.1, 0.06, 0.99}, {0, -1, 0.06}},
      {0.64, {-0.18, -0.16, 0.12}, {0.1, 0.12, 0.99}, {0, -0.99, 0.12}},
      {0.82, {-0.3, -0.15, 0.26}, {0, 0.88, 0.47}, {-0.3, -0.45, 0.84}, V3{-0.6, -1, -0.4}},
      {1, UPRIGHT.fist, UPRIGHT.blade, UPRIGHT.edge, UPRIGHT.elbow},
    },
    .free = {{0.8, -50, 20, 50, 0, 1}, {1, -68, -5, 28, -8, 0}},
  });
}
Moved STAB() {
  return next(from(LOW_BLADE), {
    .hips = {{0.15, -0.01, -0.06, -0.025, 2, -7}, {0.3, 0, -0.08, 0.035, 4, 6}, {0.4, 0, -0.08, 0.035, 4, 6}, {0.76, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.16, 1, -32, 2}, {0.3, 7, 9, -2}, {0.39, 9, 27, -4}, {0.52, 6, 14, -2}, {0.76, 2, 0, 1}},
    .arm = {
      {0.13, {-0.36, -0.2, -0.02}, {0.04, 0.06, 1}, {0, -1, 0.06}, V3{-0.5, -0.4, -1}},
      {0.2, {-0.34, -0.23, 0.06}, {0.04, 0.32, 0.95}, {0, -0.95, 0.32}, V3{-0.5, -0.4, -1}},
      {0.3, {-0.1, -0.1, 0.6}, {0.13, 0.46, 0.88}, {0, -0.88, 0.46}, V3{-0.7, -0.9, -0.2}},
      {0.37, {-0.07, -0.08, 0.65}, {0.1, 0.5, 0.86}, {0, -0.86, 0.5}},
      {0.52, {-0.25, -0.24, 0.3}, {0, 0.2, 0.98}, {0, -0.98, 0.2}, V3{-0.6, -0.7, -0.7}},
      {0.76, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow},
    },
    .free = {{0.16, -48, -34, 56, 0, 3}, {0.32, -48, 24, 62, 0, 3}, {0.42, -48, 26, 62, 0, 3}, {0.76, -68, -5, 26, -8, 0}},
  });
}

V3 mix3(const V3& a, const V3& b, double k) { return {lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)}; }
/** A stance with the hips ahead, the feet under it: what a figure has that throws one of these standing. */
void stance(Pose& p, double down, double ahead, double pitch, double yaw) {
  p.hips(0, -0.036 - down, ahead, 1 + pitch, yaw, 0);
  p.foot(L, {.x = 0.07, .z = 0.1, .yaw = 10});
  p.foot(R, {.x = -0.08, .z = -0.1, .pitch = 6, .yaw = 22});
}
constexpr double PUNCH = 0.23, CAST = 0.36, BURST = 0.42;

ClipDef punch() {
  return {.label = "Punch, on the move", .group = "Fight", .duration = 0.72, .loop = false, .squares = true,
    .fn = [] {
      const Curve fist = curve({{0, 0}, {0.12, -0.3}, {PUNCH, 1.04}, {0.3, 1}, {0.38, 0.9}, {0.72, 0}}), body = curve({{0, 0}, {0.1, -1}, {PUNCH, 0.35}, {0.31, 1}, {0.42, 0.85}, {0.72, 0}});
      return [=](Pose& p, double t) {
        const double v = fist(t), c = clamp(v, 0, 1), load = clamp(-v / 0.3, 0, 1), h = body(t + 0.02), b = body(t);
        stance(p, 0.05 + 0.02 * abs(h), 0.02 * h, 3 + 2 * c, 6 * h);
        p.spine(6 + 3 * c, 28 * b, -3 * b);
        p.head(2, -30 * b, 2 * b);
        for (const Hand side : {L, R}) p.arm(side, rest({.shrug = 6 + (side == R ? 6 * c : 0)}));
        p.reach(R, {.at = mix3(mix3(GUARD_R, {0.2, -0.1, 0.12}, load), {0.1, 0.12, 0.74}, c), .space = "body", .elbow = {0.5, -1, 0}, .roll = -80 * c});
        p.reach(L, {.at = mix3(GUARD_L, {0.1, 0.1, 0.2}, clamp(b, 0, 1)), .space = "body", .elbow = {0.3, -1, 0}});
        p.fingers(both, 1);
      };
    }()};
}

ClipDef cast() {
  return {.label = "Cast, on the move", .group = "Ranged", .duration = 0.95, .loop = false, .squares = true,
    .fn = [] {
      const Curve gather = curve({{0, 0}, {0.2, 1}, {0.26, 1}, {0.95, 0}}), out = curve({{0, 0}, {0.22, 0}, {CAST, 1.04}, {0.44, 1}, {0.56, 0.97}, {0.95, 0}}), body = curve({{0, 0}, {0.2, -1}, {CAST, 0.3}, {0.47, 1}, {0.6, 0.85}, {0.95, 0}});
      return [=](Pose& p, double t) {
        // drawn back to the ribs with the palm up, and thrown from there off the open hand
        const double g = gather(t), c = clamp(out(t), 0, 1.04), k = clamp(c, 0, 1), b = body(t), on = clamp(max(g, c), 0, 1);
        stand(p);
        stance(p, 0.02 + 0.03 * on, 0.025 * b, 2 * b, 6 * b);
        p.spine(3 + 4 * b, 28 * b, -3 * b);
        p.head(-1, -30 * b, 2 * b);
        p.arm(R, rest({.shrug = 7 * on, .wrist = V3{lerp(24 * g, -58, k), 0, 0}}));
        p.reach(R, {.at = mix3({0.2, -0.1, 0.08}, {0.12, 0.13, 0.58}, c), .space = "body", .elbow = mix3({0.5, -0.6, -1}, {1, -1, 0}, k), .roll = -52 * k, .mix = on});
        p.arm(L, {.raise = lerp(REST.raise, -46, on), .swing = lerp(REST.swing, -26 * b, on), .twist = REST.twist, .elbow = lerp(REST.elbow, 46, on)});
        p.fingers(R, lerp(0.55, 0.02, k)).fingers(L, 0.5);
      };
    }()};
}

ClipDef burst() {
  return {.label = "Cast with both hands, on the move", .group = "Ranged", .duration = 1.1, .loop = false, .squares = true,
    .fn = [] {
      const Curve gather = curve({{0, 0}, {0.24, 1}, {0.31, 1}, {1.1, 0}}), out = curve({{0, 0}, {0.28, 0}, {BURST, 1.03}, {0.5, 1}, {0.66, 0.97}, {1.1, 0}}), body = curve({{0, 0}, {0.24, -1}, {BURST, 0.7}, {0.54, 1}, {0.7, 0.8}, {1.1, 0}});
      return [=](Pose& p, double t) {
        // a ball of it between the palms at the hip on the right, and pushed off with both
        const double g = gather(t), c = clamp(out(t), 0, 1.03), k = clamp(c, 0, 1), b = body(t), on = clamp(max(g, c), 0, 1), turn = b < 0 ? 30 * b : 6 * b;
        stand(p);
        stance(p, 0.03 + 0.04 * on, 0.03 * b, 3 * b, 0.2 * turn);
        p.spine(4 + 8 * b, turn, 0);
        p.head(-2 - 3 * b, -turn, 0);
        for (const Hand side : {L, R}) {
          const double s = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 7 * on, .wrist = V3{-58 * k, 0, 0}}));
          // (each arm's own x is out to its side: gathered, both hands are off to the right, one over the other)
          p.reach(side, {.at = mix3({-s * 0.13, s > 0 ? 0.02 : -0.16, 0.24}, {0.125, 0.1, 0.56}, c), .space = "body", .elbow = {1, lerp(-0.8, -1, k), lerp(-0.4, 0, k)}, .roll = -52 * k, .mix = on});
        }
        p.fingers(both, lerp(0.45, 0.04, k));
      };
    }()};
}

ClipDef channel() {
  return {.label = "Channel, on the move", .group = "Ranged", .duration = 2, .loop = true, .squares = true,
    .fn = [](Pose& p, double, double u) {
      // it pushes back in waves, and the chest leans into each and gives a little
      const double a = u * TAU, beat = sin(a * 2), slow = sin(a), tr = sin(a * 12);
      stance(p, 0.05, 0.01 * beat, 3, slow);
      p.spine(6 + 2.5 * beat, 4 * slow, 0.8 * slow);
      p.head(-3 - beat, -4 * slow, 0);
      for (const Hand side : {L, R}) {
        p.arm(side, rest({.shrug = 7 + breath(u, 2), .wrist = V3{-58, 0, 0}}));
        p.reach(side, {.at = {0.125 + 0.008 * beat, 0.11 + 0.004 * tr, 0.55 + 0.014 * beat}, .space = "body", .elbow = {1, -1, 0}, .roll = -52});
      }
      p.fingers(both, 0.07 + 0.05 * beat);
    }};
}

}  // namespace

const Named<ClipDef>& AHEAD() {
  static const Named<ClipDef> defs{
    {"CutQuick", {.label = "Cut, on the move", .group = "Fight", .duration = 0.9, .loop = false, .squares = true, .fn = fights(CUT(), blows::oneHanded)}},
    {"HewQuick", {.label = "Hew in both hands, on the move", .group = "Fight", .duration = 1.05, .loop = false, .sized = true, .squares = true, .fn = fights(HEW(), blows::twoHands)}},
    {"StaffQuick", {.label = "Strike with a staff, on the move", .group = "Fight", .duration = 1, .loop = false, .squares = true, .fn = fights(POLE(), blows::staff([](double t) { return smoothstep(0.01, 0.25, t) * (1 - smoothstep(0.64, 0.88, t)); }))}},
    {"StabQuick", {.label = "Stab, on the move", .group = "Fight", .duration = 0.76, .loop = false, .squares = true, .fn = fights(STAB(), blows::oneHanded)}},
    {"PunchQuick", punch()},
    {"CastQuick", cast()},
    {"BurstQuick", burst()},
    {"ChannelQuick", channel()},
  };
  return defs;
}

const Named<List<ClipMark>>& AHEAD_MARKS() {
  static const Named<List<ClipMark>> all{
    {"CutQuick", {{0.34, "strike", RightHand}}},
    {"HewQuick", {{0.44, "strike", RightHand}}},
    {"StaffQuick", {{0.39, "strike", RightHand}}},
    {"StabQuick", {{0.3, "strike", RightHand}}},
    {"PunchQuick", {{PUNCH, "strike", RightHand}}},
    {"CastQuick", {{CAST, "launch", RightHand}}},
    {"BurstQuick", {{BURST, "launch", LeftHand}, {BURST, "launch", RightHand}}},
  };
  return all;
}

}  // namespace fx::anim
