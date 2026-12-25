#include "afield.h"

#include "../core/math.h"
#include "combat.h"
#include "handle.h"
#include "living.h"
#include "moves.h"
#include "social.h"
#include "story.h"

/**
 * Over the country and back: up a rope and down a rock face, along a wire, under a parachute, on skis and skates, off
 * the edge of a quay head first; on to a horse, behind its rider, off it again, and on the box of a cart.
 */
namespace fx::anim {
namespace {

/** Leg length of the usual body, metres: what a length in `p.hips` and `p.foot` is measured in. */
constexpr double LEGS = 0.87;
/** `MOUNTED`, so measured. */
constexpr V3 UP = {MOUNTED[0] / LEGS, MOUNTED[1] / LEGS, 0};
/** Where the pommel and the cantle of the saddle are, and the near stirrup, from who stands beside it. */
constexpr V3 POMMEL = {-0.52, 1.11, 0.2}, CANTLE = {-0.52, 1.12, -0.2};

/** The whole of a pose moved by so many leg lengths. */
void moveBy(Pose& p, double x, double y, double z) {
  p.hipsOffset.add(Vec3(x, y, z));
  for (FootPose* f : {&p.footL, &p.footR}) f->x += x, f->y += y, f->z += z;
}
void riding(Pose& p) {
  SOCIAL().at("Ride").fn(p, 0, 0);
  moveBy(p, UP[0], UP[1], 0);
}

/** Beside the horse to into its saddle, `s` seconds into `Mount`; `Dismount` is the same way back. */
void mounting(Pose& p, double s) {
  static const Curve x = curve({{0, 0}, {0.45, -0.05}, {0.75, -0.1}, {1.05, -0.3}, {1.35, -0.42}, {1.8, UP[0]}, {2.3, UP[0]}});
  static const auto y = track({{0, -0.03, 0}, {0.4, -0.04, 0}, {0.72, -0.06, 0}, {1.2, 0.54, 0.8}, {1.42, 0.62, 0}, {1.86, UP[1] - 0.2, 0}, {2.3, UP[1] - 0.2, 0}});
  static const Curve z = curve({{0, 0}, {0.7, -0.1}, {1.1, -0.06}, {1.8, 0.01}, {2.3, 0.01}});
  static const Curve yaw = curve({{0, 0}, {0.4, -66}, {0.8, -78}, {1.15, -66}, {1.5, -30}, {1.85, 0}, {2.3, 0}});
  static const Curve lean = curve({{0, 0}, {0.45, 6}, {0.75, 8}, {1.15, 36}, {1.45, 40}, {1.85, 12}, {2.3, 15}});
  // the leg that goes over: off the ground, out behind as the other one stands up in the stirrup, over the croup and down
  static const Curve rx = curve({{0, -0.02}, {0.8, -0.02}, {1.05, 0.1}, {1.25, -0.1}, {1.42, -0.62}, {1.62, -1.12}, {1.84, UP[0] - 0.3}, {2.3, UP[0] - 0.3}});
  static const auto ry = track({{0, 0, 0}, {0.78, 0, 0}, {1.06, 0.6, 3}, {1.3, 1.12, 1}, {1.46, 1.2, 0}, {1.84, UP[1] + 0.24, 0}, {2.3, UP[1] + 0.24, 0}});
  static const Curve rz = curve({{0, -0.02}, {0.32, -0.02}, {0.44, -0.16}, {0.8, -0.16}, {1.08, -0.5}, {1.3, -0.74}, {1.46, -0.6}, {1.66, -0.1}, {1.84, 0.06}, {2.3, 0.06}});
  stand(p);
  const double turn = yaw(s), l = lean(s), own = smoothstep(1.62, 2.12, s);
  p.hips(x(s), y(s), z(s), l * 0.62, turn, 0);
  p.spine(l * 0.38, -turn * 0.12, 0);
  p.head(-l * 0.5, -turn * 0.1 - 14 * pulse(s, 0.9, 1.2, 1.5, 1.8), 0);
  // a hand on the pommel and one on the cantle, which lets go as the leg comes over it and goes to the pommel too
  const double on = smoothstep(0.12, 0.42, s) * (1 - own), shift = smoothstep(1.12, 1.34, s);
  p.arm(L, rest({.shrug = 6 * on})).arm(R, rest({.shrug = 6 * on}));
  p.reach(L, {.at = POMMEL, .space = "world", .elbow = {1, -0.3, -0.4}, .roll = -70, .mix = on});
  const V3 to = mix3(CANTLE, {POMMEL[0] - 0.1, POMMEL[1], POMMEL[2] - 0.02}, shift);
  p.reach(R, {.at = {-to[0], to[1] + 0.12 * sin(PI * shift), to[2]}, .space = "world", .elbow = {1, -0.2, -0.5}, .roll = -70, .mix = on});
  p.fingers(both, lerp(0.42, 0.75, on));
  // the near foot to the stirrup, turned to the horse, and it stands on that
  const double up = smoothstep(0.42, 0.74, s), a = smoothstep(1.4, 1.84, s);
  p.foot(L, {.x = lerp(0.06, UP[0] + 0.3, up), .y = lerp(0, UP[1] + 0.24, up) + 0.1 * hopOver((s - 0.42) / 0.36, 1), .z = lerp(0.02, 0.06, up), .pitch = lerp(lerp(0, 14, up), -10, a), .yaw = lerp(lerp(18, -52, smoothstep(0.02, 0.22, s)), 22, max(a, 0)), .free = up});
  if (s < 0.42) p.footL.y = hopOver((s - 0.02) / 0.2, 0.04);
  p.foot(R, {.x = rx(s), .y = ry(s) + hopOver((s - 0.24) / 0.2, 0.04), .z = rz(s), .pitch = lerp(48 * pulse(s, 0.68, 0.84, 1.3, 1.7), -10, a), .yaw = lerp(lerp(24, 82, smoothstep(0.24, 0.44, s)), 22, smoothstep(1.0, 1.4, s)), .free = smoothstep(0.78, 0.96, s)});
  if (own > 0) mixPose(p, riding, own);
}

/** The clips on a rope, on a wire and under a canopy. */
void hung(Named<ClipDef>& d) {
  d["ClimbRope"] = {.label = "Climb a rope", .group = "Traverse", .duration = 1.8, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // hand over hand up a rope that hangs before the breast and between the feet. What has hold of it goes down with it at
      // one pace: each hand from over the head to the breast, the feet, crossed on it, as the knees go out straight; then those
      // are drawn up together while both hands hold
      constexpr double HOLD = 0.7, PACE = 0.62, FEET = 0.58;
      const auto hand = [](double v) { v -= floor(v); return v < HOLD ? 0.47 - PACE * v : lerp(0.47 - PACE * HOLD, 0.47, smoothstep(0, 1, (v - HOLD) / (1 - HOLD))); };
      const auto free = [](double v) { v -= floor(v); return v < HOLD ? 0 : sin((PI * (v - HOLD)) / (1 - HOLD)); };
      const auto feet = [](double v) { v -= floor(v); return v < FEET ? 0.42 - 0.62 * v : lerp(0.42 - 0.62 * FEET, 0.42, smoothstep(0, 1, (v - FEET) / (1 - FEET))); };
      const double a = u * TAU, k = feet(u + 0.12), up = (k - 0.06) / 0.36, side = sin(a + 0.6);
      p.hips(0.012 * side, 0.02, -0.17 - 0.05 * up, 10 + 16 * up, 3 * side, 3 * side);
      p.spine(-8 + 14 * up, -4 * side, -5 * side);
      p.head(-22 - 4 * up, 0, 0);
      for (Hand s : {L, R}) {
        const double v = s == L ? u : u + 0.5, y = hand(v), f = free(v);
        p.arm(s, rest({.shrug = 4 + 30 * max(0, y)}));
        p.reach(s, {.at = {0.012 + 0.03 * f, y, 0.23 + 0.05 * f}, .space = "body", .point = "grip", .elbow = {0.9, -0.8, -0.1}});
        p.grip(s, {.up = {0, 1, 0}, .fwd = {s == L ? -0.8 : 0.8, 0, 0.6}});
        p.fingers(s, 0.95 - 0.5 * f);
      }
      // the rope runs over the right foot from the outside and is trodden fast by the left
      p.foot(R, {.x = 0.1, .y = k, .z = 0.07, .pitch = 14 + 18 * (1 - up), .yaw = 26, .free = 1});
      p.foot(L, {.x = -0.07, .y = k + 0.055, .z = 0.115, .pitch = 26 + 14 * (1 - up), .yaw = 24, .free = 1});
    }};

  d["Rappel"] = {.label = "Abseil down a wall", .group = "Traverse", .duration = 2.2, .loop = true,
    .fn = [] {
      // sat back in the harness with the feet flat on the wall, the rope from the belt up over it: the knees give, a push, and
      // out and down in one swing with the legs hanging; and the feet meet the wall again and take it up
      const auto out = track({{0, 0, 0}, {0.36, -0.07, 0}, {0.56, 0.04, 2.6}, {1.02, 0.5, 0}, {1.5, 0.05, -1.7}, {1.72, -0.09, 0}, {2.2, 0, 0}});
      const Curve off = curve({{0, 0}, {0.56, 0}, {0.66, 1}, {1.3, 1}, {1.5, 0}, {2.2, 0}});
      return [=](Pose& p, double t) {
        const double o = out(t), f = clamp(off(t), 0, 1), give = max(0, -o) / 0.09;
        const Trunk hips{.y = 0.02 - 0.05 * o, .z = 0.12 - o, .pitch = -26 - 6 * give + 12 * f};
        p.hips(0.02 * f, hips.y, hips.z, hips.pitch, -4, 0);
        p.spine(22 + 8 * give - 6 * f, 4, 0);
        p.head(10 + 6 * f, -24 + 10 * f, 0);  // a look down past the hip on the side of the brake hand
        // the left hand on the rope before the face, to steady; the right one has it by the hip, and lets it run
        p.arm(L, rest({.shrug = 6}));
        p.reach(L, {.at = {-0.12, 0.16, 0.36}, .space = "body", .point = "grip", .elbow = {0.9, -0.9, -0.1}});
        p.grip(L, {.up = {0, 0.94, 0.34}, .fwd = {-0.8, 0, 0.5}});
        p.arm(R, rest({.shrug = 2}));
        p.reach(R, {.at = {0.26, -0.02 - 0.05 * f, -0.06 - 0.03 * f}, .space = "hips", .point = "grip", .elbow = {0.9, 0.1, -1}});
        p.grip(R, {.up = {0.25, 0.75, 0.6}, .fwd = {0.5, -0.5, 0.4}});
        p.fingers(L, 0.85).fingers(R, 0.95 - 0.25 * f);
        // on the wall, 0.8 of a leg ahead: the soles flat to it; off it they hang out ahead of the seat with the knees bent
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1;
          const FootPose air = legFrom(side, hips, {.down = 0.56, .fwd = 0.52, .out = 0.1, .pitch = -34});
          p.foot(side, {.x = lerp(g * 0.1, air.x, f), .y = lerp(g > 0 ? 0.9 : 0.8, air.y, f), .z = lerp(0.8, air.z, f), .pitch = lerp(-84, air.pitch, f), .yaw = 8, .free = 1});
        }
      };
    }()};

  d["ZipLine"] = {.label = "Slide down a wire", .group = "Traverse", .duration = 1.6, .loop = true, .speed = 9,
    .fn = [] {
      const auto look = looks(1.6, {{0.2, 6, 0}, {1.0, -5, 0}});
      return [=](Pose& p, double, double u) {
        // from the bar of a trolley by both hands: the body trails a little behind them, the knees drawn up before it, all of
        // it swinging and shaking with the wire
        const double a = u * TAU, sway = sin(a), shake = sin(a * 5) * 0.4 + sin(a * 8) * 0.3;
        const Trunk hips{.y = 0.24 + 0.008 * shake, .z = -0.2 + 0.02 * sway, .pitch = 14 + 4 * sway};
        p.hips(0.02 * cos(a), hips.y, hips.z, hips.pitch, 3 * cos(a), 4 * cos(a));
        p.spine(-6 - 2 * sway, 0, -3 * cos(a));
        p.head(-12, 0, -2 * cos(a));
        for (Hand s : {L, R}) {
          const double g = s == L ? 1 : -1;
          p.arm(s, rest({.shrug = 17}));
          p.reach(s, {.at = {0.13, 2.1, 0.1}, .space = "world", .point = "grip", .elbow = {1, 0, 0.35}});
          p.grip(s, {.up = {-g, 0, 0}, .fwd = {0, 0.5, 1}});
          p.foot(s, legFrom(s, hips, {.down = 0.58 + 0.03 * sin(a - 0.8 + 0.4 * g), .fwd = 0.4 + 0.05 * sin(a - 1), .out = 0.03, .pitch = 30 + 5 * sin(a - 1.4)}));
        }
        p.fingers(both, 0.95);
        lookWith(p, look(u), 0.1, 0);
      };
    }()};

  d["Parachute"] = {.label = "Hang under a parachute", .group = "Traverse", .duration = 5, .loop = true,
    .fn = [] {
      const auto look = looks(5, {{0.5, 24, -14}, {1.9, -20, -18}, {3.3, 6, -4}, {4.3, 0, -10}});
      // a toggle pulled down on the left and the canopy turns that way, then the other: the whole body swings out under it
      const Curve pullL = curve({{0, 0}, {0.12, 0}, {0.24, 1}, {0.38, 1}, {0.5, 0}, {1, 0}}, true), pullR = curve({{0, 0}, {0.56, 0}, {0.68, 1}, {0.8, 1}, {0.92, 0}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double a = u * TAU, roll = 8 * sin(a - 0.6), lag = sin(a - 1.3);
        const Trunk hips{.y = 0.06, .z = 0.02 + 0.02 * sin(2 * a), .pitch = -8 + 2 * sin(2 * a)};
        p.hips(0.05 * sin(a - 0.6), hips.y, hips.z, hips.pitch, 5 * sin(a), roll);
        p.spine(10, 3 * sin(a), -roll * 0.5);
        p.head(6, 0, -roll * 0.4);
        for (Hand s : {L, R}) {
          const double k = clamp(s == L ? pullL(u) : pullR(u), 0, 1);
          p.arm(s, rest({.shrug = 14 * (1 - k)}));
          p.reach(s, {.at = mix3({0.27, 0.53, 0.1}, {0.31, 0.12, 0.17}, k), .space = "chest", .point = "grip", .elbow = {1, -0.5, -0.1}});
          p.grip(s, {.up = {s == L ? -0.9 : 0.9, 0.2, 0}, .fwd = {0, 0.6, 0.8}});
        }
        p.fingers(both, 0.92);
        p.foot(L, but(legFrom(L, hips, {.down = 0.85, .fwd = 0.3, .out = 0.03 + 0.05 * lag, .pitch = 26}), [](FootPose& f) { f.yaw = 10; }));
        p.foot(R, but(legFrom(R, hips, {.down = 0.88, .fwd = 0.2, .out = 0.03 - 0.05 * lag, .pitch = 32}), [](FootPose& f) { f.yaw = 10; }));
        lookWith(p, look(u), 0.15, 0);
      };
    }()};
}

/** The clips over snow, ice and water. */
void gliding(Named<ClipDef>& d) {
  d["Ski"] = {.label = "Ski downhill", .group = "Traverse", .duration = 3, .loop = true, .speed = 9,
    .fn = [](Pose& p, double, double u) {
      // down the hill in linked turns: low in the turn with the weight on the outer ski and the hips laid in, up and light
      // between two, a pole put in on the inside as the next begins; the chest and the eyes stay down the hill
      const double a = u * TAU, s = sin(a), low = 0.5 - 0.5 * cos(2 * a), soft = sign(s) * pow(abs(s), 0.8), chop = 0.006 * sin(a * 9);
      // (s > 0: a turn to the left, the left ski the inner one)
      p.hips(0.13 * soft, -0.24 - 0.13 * low + chop, -0.13 - 0.03 * low, 30 + 6 * low, 9 * s, -9 * soft);
      p.spine(18 + 4 * low, -8 * s, 14 * soft);
      p.head(-34 - 6 * low, -3 * s, -4 * soft);
      const auto plant = [](double v) { return pulse(v - floor(v), 0.36, 0.46, 0.5, 0.62); };
      for (Hand side : {L, R}) {
        const double g = side == L ? 1 : -1, k = plant(side == L ? u + 0.5 : u);  // the left pole as the right turn ends
        p.arm(side, rest({.shrug = 3}));
        p.reach(side, {.at = {0.31 - 0.03 * k, -0.14 + 0.05 * k - 0.03 * g * soft, 0.34 + 0.13 * k}, .space = "body", .point = "grip", .elbow = {1, -0.4, -0.4}});
        p.grip(side, {.up = {0.12 * g, lerp(0.62, 0.97, k), lerp(0.78, 0.2, k)}, .fwd = {-0.5 * g, 0, 0.86}});
        const double inner = max(0, g * s);
        p.foot(side, {.x = -0.03 * g - 0.05 * soft, .y = 0.012 * inner, .z = 0.05 + 0.07 * inner - 0.02 * (1 - inner), .yaw = g * 12 * s});
      }
      p.fingers(both, 0.92);
    }};

  d["Skate"] = {.label = "Skate", .group = "Traverse", .duration = 1.8, .loop = true, .speed = 5,
    .fn = [] {
      // one long glide on each foot: the leg that carries is bent and under the breast, the other goes out to the side till it
      // is straight, leaves the ice, and is brought in again behind; the arms swing across to it
      const Curve out = curve({{0, 0.02}, {0.3, 0}, {0.5, 0.06}, {0.66, 0.5}, {0.76, 0.52}, {0.92, 0.1}, {1, 0.02}}, true);
      const Curve back = curve({{0, 0.06}, {0.3, 0.04}, {0.5, 0}, {0.66, -0.2}, {0.78, -0.42}, {0.9, -0.34}, {1, 0.06}}, true);
      const Curve lift = curve({{0, 0}, {0.62, 0}, {0.7, 0.03}, {0.82, 0.15}, {0.94, 0.06}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double a = u * TAU, s = sin(a + 0.35), low = -0.27 + 0.03 * cos(2 * a - 0.5);
        p.hips(0.11 * s, low, -0.15, 32, -7 * s, 5 * s);
        p.spine(16, 14 * s, -3 * s);
        p.head(-34, -7 * s, -3 * s);
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1, v = side == L ? u : u + 0.5, w = v - floor(v), y = clamp(lift(v), 0, 1), sw = sin(a + 0.5) * g;
          p.arm(side, {.raise = -62 - 6 * sw, .swing = 34 - 62 * sw, .fwd = 8 + 16 * max(0, -sw), .twist = -10, .elbow = 40 + 26 * max(0, -sw), .shrug = 3});
          p.foot(side, {.x = g * (out(v) - 0.05), .y = y, .z = back(v), .pitch = 30 * smoothstep(0, 0.12, y), .yaw = 8 + 16 * pulse(w, 0.44, 0.6, 0.8, 0.96), .free = smoothstep(0, 0.05, y)});
        }
        p.fingers(both, 0.45);
      };
    }()};

  d["Dive"] = {.label = "Dive in", .group = "Traverse", .duration = 2.5, .loop = false, .ends = V3{0, -1.1, 4}, .into = "Swim", .fine = true,
    .fn = [] {
      // off an edge 0.6 m over the water, head first: down with the arms back, up with them and off both feet, over in the air
      // with the hands together ahead of the head; under, levelled out by the hands, and up into the first stroke
      constexpr double GO = 0.62, endY = -1.1 / LEGS, endZ = 4 / LEGS;
      const auto y = track({{0, -0.03, 0}, {0.34, -0.3, 0}, {GO, 0.12, 2.2}, {1.4, -1.6, -6.6}, {1.72, -2.42, -0.7}, {2.08, -2.16, 1}, {2.5, endY - 0.42, 0}});
      const auto z = track({{0, 0, 0}, {0.34, -0.1, 0}, {GO, 0.48, 2.9}, {1.4, 2.75, 2.9}, {1.75, 3.55, 1.8}, {2.5, endZ, 1.26}});
      const Curve pitch = curve({{0, 0}, {0.34, 34}, {GO, 52}, {0.9, 96}, {1.2, 134}, {1.42, 142}, {1.7, 104}, {2.05, 74}, {2.5, 80}});
      const Curve arms = curve({{0, 0}, {0.32, -52}, {GO - 0.04, 128}, {0.86, 158}, {1.12, 180}, {2.1, 180}, {2.5, 180}});
      return [=](Pose& p, double t) {
        stand(p);
        const double f = pitch(t), air = smoothstep(GO - 0.16, GO + 0.3, t), on = smoothstep(0, 0.2, t), c = pulse(t, 0.08, 0.34, 0.36, GO);
        // (what falls as a thing falls is the weight, which goes from over the hips to ahead of them as the body turns over)
        const Trunk hips{.y = y(t) + 0.13 * (0.616 - cos(f * DEG)) * smoothstep(GO - 0.06, GO, t) * (1 - smoothstep(1.36, 1.9, t)), .z = z(t), .pitch = f};
        p.hips(0, hips.y, hips.z, f, 0, 0);
        p.spine(14 * c + 8 * pulse(t, GO, 1, 1.5, 1.8) - 10 * pulse(t, 1.4, 1.6, 1.9, 2.3), 0, 0);
        p.head(lerp(-0.5 * f, 6, smoothstep(0.6, 0.95, t)) * on - 40 * smoothstep(1.55, 2.3, t), 0, 0);
        for (Hand s : {L, R}) p.arm(s, mixArm(REST, {.raise = -86 - 4 * smoothstep(0.7, 1, t), .swing = arms(t), .twist = 0, .elbow = 6, .shrug = 14 * smoothstep(0.6, 1, t)}, on));
        p.fingers(both, lerp(0.42, 0.04, on));
        for (Hand s : {L, R}) {
          const double g = s == L ? 1 : -1;
          FootPose w = legFrom(s, hips, {.down = 0.99, .fwd = 0.03 * g * sin(9 * (t - 1.5)) * smoothstep(1.5, 1.8, t), .out = -0.03, .pitch = 62});
          // (the joint of the hip is under the middle of the hips and goes round with them: out by that much, the knee is straight)
          w.y += 0.05 * (1 - cos(f * DEG)), w.z -= 0.05 * sin(f * DEG);
          p.foot(s, {.x = lerp(0.03 * g, w.x, air), .y = lerp(0.06 * smoothstep(0.5, GO, t), w.y, air), .z = lerp(0.01, w.z, air), .pitch = lerp(46 * smoothstep(0.42, GO, t), w.pitch, air), .yaw = lerp(14, 0, air), .free = air});
        }
        const double k = smoothstep(2, 2.5, t);
        if (k > 0) mixPose(p, [](Pose& o) {
          MOVES().at("Swim").fn(o, 0, 0);
          moveBy(o, 0, endY, endZ);
        }, k);
      };
    }()};
}

/** The clips with a horse. */
void horses(Named<ClipDef>& d) {
  d["RidePillion"] = {.label = "Ride behind another", .group = "Act", .duration = 0.7, .loop = true, .speed = 6,
    .fn = [](Pose& p, double, double u) {
      // astride behind whoever has the reins, close up to them, both arms round their waist and a cheek beside their shoulder;
      // the same seat goes up and down under both
      const double a = u * TAU;
      p.hips(0, -0.2 + 0.035 * sin(a), 0.01 * cos(a), 6 + 4 * cos(a), 0, 0);
      p.spine(9 - 6 * cos(a), 4, -3);
      p.head(-6 + 3 * cos(a), 16, -5);
      for (Hand side : {L, R}) {
        const double g = side == L ? 1 : -1;
        p.arm(side, rest({.shrug = 4}));
        p.reach(side, {.at = {side == L ? -0.03 : -0.02, -0.14 + 0.012 * sin(a), side == L ? 0.47 : 0.45}, .space = "body", .point = "grip", .elbow = {1, -0.45, 0.1}});
        p.grip(side, {.up = {0.1 * g, 1, 0}, .fwd = {-g, 0, 0.15}});
      }
      p.fingers(L, 0.62).fingers(R, 0.5);
      p.foot(L, {.x = 0.27, .y = 0.16 + 0.012 * sin(a - 0.4), .z = 0.0, .pitch = 14, .yaw = 18, .free = 1});
      p.foot(R, {.x = -0.27, .y = 0.16 + 0.012 * sin(a - 0.4), .z = 0.0, .pitch = 14, .yaw = 18, .free = 1});
    }};

  d["Mount"] = {.label = "Get on a horse", .group = "Traverse", .duration = 2.3, .loop = false, .ends = MOUNTED, .into = "Ride", .fn = mounting};

  d["Dismount"] = {.label = "Get off a horse", .group = "Traverse", .duration = 2.1, .loop = false, .ends = V3{-MOUNTED[0], -MOUNTED[1], 0}, .from = "Ride",
    .fn = [] {
      // the way up again, from its end: slower over the croup and quicker to the ground
      const Curve back = curve({{0, 2.3}, {0.2, 2.1}, {0.95, 1.3}, {1.42, 0.82}, {1.75, 0.4}, {2.1, 0}});
      return [=](Pose& p, double t) {
        mounting(p, clamp(back(t), 0, 2.3));
        moveBy(p, -UP[0], -UP[1], 0);
        for (Hand side : {L, R})
          if (auto& r = p.reachOf(side); r && r->space == "world") r->at = {r->at[0] + (side == L ? 1 : -1) * -MOUNTED[0], r->at[1] - MOUNTED[1], r->at[2]};
      };
    }()};

  d["DriveCart"] = {.label = "Drive a cart", .group = "Act", .duration = 4, .loop = true, .speed = 2.2,
    .fn = [] {
      const auto look = looks(4, {{0.6, 14, 0}, {2.1, -12, 0}, {3.2, 0, 0}});
      return [=](Pose& p, double, double u) {
        // on the box of a cart at a trot, the feet braced on the board ahead, elbows on the knees nearly, a rein in each hand;
        // the wheels come up through the seat, and now and then the reins are given a shake
        const double a = u * TAU, jolt = 0.55 * sin(a * 7) + 0.45 * sin(a * 11 + 1), rock = sin(a * 2), shake = pulse(u, 0.52, 0.55, 0.62, 0.68), flick = shake * sin((u - 0.52) * TAU * 14);
        p.hips(0.008 * sin(a * 3), -0.484 + 0.007 * jolt, -0.08, -4 + 2 * rock, 0, 1.6 * sin(a * 3));
        p.spine(22 - 3 * rock - 0.8 * jolt, 0, -1.4 * sin(a * 3 - 0.4));
        p.head(-15 + 2 * rock + 0.8 * jolt, 0, 0);
        for (Hand side : {L, R}) {
          p.arm(side, rest({.shrug = 2}));
          p.reach(side, {.at = {0.1, -0.2 + 0.006 * jolt + 0.05 * shake + 0.035 * flick, 0.33 + 0.012 * sin(a * 4 + (side == L ? 0 : 0.7)) + 0.03 * shake}, .space = "body", .elbow = {0.9, -0.8, -0.3}, .roll = -24});
        }
        p.fingers(both, 0.9);
        p.foot(L, {.x = 0.05, .y = 0.02, .z = 0.6, .pitch = -22, .yaw = 12});
        p.foot(R, {.x = -0.06, .y = 0.02, .z = 0.54, .pitch = -18, .yaw = 16});
        lookWith(p, look(u), 0.2, 0);
      };
    }()};
}

}  // namespace

const Named<ClipDef>& AFIELD() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    hung(d);
    gliding(d);
    horses(d);
    return d;
  }();
  return all;
}

const Named<List<ClipMark>>& AFIELD_MARKS() {
  static const Named<List<ClipMark>> all{
    {"ClimbRope", {{0, "reach", LeftHand}, {0.9, "reach", RightHand}}},
    {"Rappel", {{1.5, "step", LeftFoot}, {1.5, "step", RightFoot}}},
    {"Skate", {{0, "step", LeftFoot}, {0.9, "step", RightFoot}}},
    {"Mount", {{0.42, "reach", LeftHand}, {0.74, "step", LeftFoot}, {1.84, "step", RightFoot}}},
    {"Dismount", {{1.44, "step", RightFoot}, {1.74, "step", LeftFoot}}},
  };
  return all;
}

}  // namespace fx::anim
