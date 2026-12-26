#include "hurt.h"

#include "../core/math.h"
#include "combat.h"
#include "living.h"
#include "story.h"
#include "weight.h"

namespace fx::anim {
namespace {

constexpr auto T = THROWN;
constexpr double GROUND = T.speed / LEG, HANG = 0.72;
/** The body of one who is in the air from the push until the first foot is down, `y0` and `y1` high then, and gives `deep` as it lands. */
auto borne(double y0, double y1, double deep) {
  const double air = T.lands - T.leaps, up = (0.5 * GRAVITY * HANG * air) / LEG, drift = (y1 - y0) / air;
  const auto ground = track({{0, -0.03, 0}, {T.leaps, y0, up + drift}, {T.lands, y1, drift - up}, {0.6, deep, 0}, {0.74, deep + 0.03, 0.4}, {1.12, -0.03, 0}});
  return [=](double t) { return t > T.leaps && t < T.lands ? flight(t, T.leaps, T.lands, y0, y1, HANG) : ground(t); };
}
/** A foot over the ground that goes by: how far along the way the figure goes (leg lengths), and how high. */
struct Step { double way, y; };
/** It is with the ground until `off`, through the air by `keys`, on it again at `on` and `by` from where it stands; `up` how high. */
auto carried(double off, double on, double by, const List<V2>& keys, const List<V3>& up) {
  List<V2> along{{off, -GROUND * off}};
  List<V3> above{{off, 0, 3}};
  along.insert(along.end(), keys.begin(), keys.end()), above.insert(above.end(), up.begin(), up.end());
  along.push_back({on, by + GROUND * max(0, T.travels - on)}), above.push_back({on, 0, -5});
  return [=, through = curve(along), high = track(above)](double t) {
    return Step{t < off ? -GROUND * t : t < on ? through(t) : by + GROUND * max(0, T.travels - t), t < off || t >= on ? 0 : high(t)};
  };
}
/** What comes round again every `every` seconds, by keys in seconds. */
auto round(double every, List<V2> keys) {
  for (V2& k : keys) k[0] /= every;
  return [every, c = curve(keys, true)](double t) { return c(t / every); };
}

ClipDef hitBehind() {
  const Curve k = curve({{0, 0}, {0.09, 1.15}, {0.2, 1}, {0.34, 0.75}, {0.7, 0}});
  const Curve hip = curve({{0, 0}, {0.14, 1.08}, {0.24, 1}, {0.34, 0.7}, {0.5, 0.12}, {0.7, 0}});
  return {.label = "Hit: from behind", .group = "Fight", .duration = 0.7, .loop = false,
    .fn = [=](Pose& p, double t) {
      stand(p);
      const double v = k(t), h = hip(t), c = clamp(v, 0, 1);
      const V2 out = stepped(t, 0, 0.15, 0.06), home = stepped(t, 0.46, 0.67, 0.05);
      // struck between the shoulders: the chest is gone ahead before the head and the arms know of it, and a foot goes out in front
      p.hips(0.02 * h + 0.07 * pulse(t, 0.34, 0.47, 0.6, 0.7), -0.03 - 0.05 * clamp(h, 0, 1), 0.13 * h, 9 * h, -8 * h, 0);
      p.spine(25 * v, -10 * v, 3 * v);
      p.head(-34 * pulse(t, 0, 0.07, 0.13, 0.3) + 8 * k(t - 0.12), 6 * v, 0);
      p.arm(L, mixArm(REST, {.raise = -40, .swing = -34, .twist = -10, .elbow = 30, .shrug = 14}, clamp(k(t - 0.02), 0, 1)));
      p.arm(R, mixArm(REST, {.raise = -34, .swing = -40, .twist = -10, .elbow = 38, .shrug = 14}, clamp(k(t - 0.03), 0, 1)));
      p.fingers(both, lerp(0.45, 0.05, c));
      p.foot(R, {.x = -0.07, .y = out[1] + home[1], .z = -0.02 + 0.24 * (out[0] - home[0]), .yaw = 18});
    }};
}

/** On its right side: thrown to its left (mirrored for the other side). */
ClipDef hitSide() {
  const Curve k = curve({{0, 0}, {0.09, 1.15}, {0.2, 1}, {0.34, 0.75}, {0.7, 0}});
  const Curve hip = curve({{0, 0}, {0.14, 1.08}, {0.24, 1}, {0.34, 0.7}, {0.5, 0.12}, {0.7, 0}});
  return {.label = "Hit: from the side", .group = "Fight", .duration = 0.7, .loop = false,
    .fn = [=](Pose& p, double t) {
      stand(p);
      const double v = k(t), h = hip(t), c = clamp(v, 0, 1);
      const V2 out = stepped(t, 0, 0.15, 0.06), home = stepped(t, 0.46, 0.67, 0.05);
      p.hips(0.11 * h - 0.09 * pulse(t, 0.32, 0.46, 0.62, 0.7), -0.03 - 0.05 * clamp(h, 0, 1), 0, 2 * h, 0, -6 * h);
      p.spine(6 * v, 8 * v, -27 * v);
      // the head stays where it was for a moment, the ear on the shoulder that was struck, and is whipped after
      p.head(0, -10 * v, 30 * pulse(t, 0, 0.07, 0.13, 0.32) - 8 * k(t - 0.12));
      // the elbow comes down on the side that has it; the other arm is flung out over the ground it is going to
      p.arm(R, mixArm(REST, {.raise = -70, .swing = 16, .twist = 20, .elbow = 92, .shrug = 12}, clamp(k(t - 0.05), 0, 1)));
      p.arm(L, mixArm(REST, {.raise = 14, .swing = 6, .twist = 0, .elbow = 28}, clamp(k(t - 0.03), 0, 1)));
      p.fingers(both, lerp(0.45, 0.1, c));
      p.foot(L, {.x = 0.07 + 0.17 * (out[0] - home[0]), .y = out[1] + home[1], .z = 0.02, .yaw = 20});
    }};
}

ClipDef rooted() {
  return {.label = "Held by the feet", .group = "Fight", .duration = 3.4, .loop = true,
    .fn = [](Pose& p, double t) {
      // one foot is pulled at with everything over the other, then that one, and between the two it hangs in the knees and has another look round
      const double r = pulse(t, 0.3, 0.6, 0.94, 1.18), l = pulse(t, 1.62, 1.9, 2.2, 2.44), pull = r + l, over = r - l;
      const double gives = pulse(t, 0.98, 1.24, 1.32, 1.62) + pulse(t, 2.24, 2.5, 2.58, 2.95);
      // (it does not come: the pull shakes)
      const double shake = pull * sin(t * TAU * (24 / 3.4));
      p.hips(0.1 * over, -0.115 + 0.075 * pull - 0.045 * gives, -0.01 - 0.02 * pull, 9 + 3 * pull + 6 * gives, -14 * over, -12 * over);
      p.spine(9 + 5 * pull + 9 * gives, 12 * over, -5 * over + 0.8 * shake);
      p.head(4 + 22 * pull - 2 * gives, -16 * over + 16 * pulse(t, 2.7, 2.95, 3.1, 3.4), 6 * over + shake);
      // the arms go up and out with the pull, for balance, and stay free to be used
      p.arm(L, {.raise = -48 + 14 * l + 52 * r - 10 * gives, .swing = 22 - 12 * l, .twist = 10, .elbow = 64 - 30 * r + 16 * l, .shrug = 4 + 6 * pull});
      p.arm(R, {.raise = -48 + 14 * r + 52 * l - 10 * gives, .swing = 22 - 12 * r, .twist = 10, .elbow = 64 - 30 * l + 16 * r, .shrug = 4 + 6 * pull});
      p.fingers(both, 0.55 + 0.4 * pull);
      // both soles stay where they are: no more than a heel comes up
      p.foot(L, {.x = 0.13, .z = 0.07, .pitch = 13 * l + 0.8 * l * shake, .yaw = 16}).foot(R, {.x = -0.13, .z = -0.08, .pitch = 13 * r + 0.8 * r * shake, .yaw = 26});
    }};
}

/** Not there: standing as it was left, a hand forgotten halfway to something, the head going down as in a doze and brought up again to look at nothing. */
ClipDef dazed() {
  const auto nods = round(6, {{0, 0}, {1.4, 0.25}, {3.1, 1}, {3.7, 0.95}, {4.25, -0.1}, {4.8, 0.03}});
  const auto sway = round(6, {{0, 0}, {1.3, 0.8}, {2.9, -0.5}, {4.4, 0.35}});
  return {.label = "Dazed", .group = "Fight", .duration = 6, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double n = nods(u * 6), s = sway(u * 6), late = sway(u * 6 - 0.35), b = breath(u, 2);
      p.hips(0.016 * s, -0.022, 0.012 * late, -2 + 1.5 * n, 4, 2 * s);
      p.spine(4 + 7 * n + b, 2 * late, 3 * s);
      p.head(-13 + 34 * n, 6, -16 - 5 * late + 7 * n);
      p.arm(L, rest({.raise = -84 + s, .swing = -2 + 2 * late, .elbow = 8, .shrug = -6}));
      p.arm(R, rest({.shrug = -4}));
      p.reach(R, {.at = {0.05, -0.15 - 0.075 * n - 0.01 * s, 0.33 - 0.03 * n}, .space = "body", .elbow = V3{0.5, -1, -0.2}, .roll = 34});
      p.fingers(L, 0.3).fingers(R, 0.34);
      p.foot(L, {.x = 0.02, .z = 0.03, .yaw = 14}).foot(R, {.x = -0.02, .z = -0.03, .yaw = 18});
    }};
}

/** On its feet and no more: the weight off the hurt right side, that knee soft, the left hand pressed to it; a breath that is cut short, and one stab of it that folds the body over. */
ClipDef woundedStand() {
  const auto stab = round(5.2, {{0, 0}, {2.8, 0}, {3.05, 1}, {3.4, 0.85}, {4.3, 0.15}});
  const auto up = round(5.2, {{0, 0}, {0.7, 1}, {2.2, 0.85}, {2.9, 0.3}, {3.2, -0.3}, {4.2, 0}});
  return {.label = "Stand wounded", .group = "Fight", .duration = 5.2, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double t = u * 5.2, b = breath(u, 3), s = stab(t), e = up(t), sway = sin(u * TAU);
      p.hips(0.058 + 0.006 * sway, -0.075 - 0.035 * s, -0.02, 11 + 4 * s, 6, -1 - 3 * s);
      p.spine(17 + 9 * s - 1.5 * b, -8 - 3 * s, -8 - 5 * s - sway);
      p.head(6 + 10 * s - 16 * e, 5 + 5 * e, 2 + 4 * s);
      p.arm(L, rest({.shrug = 6 + 4 * s - b, .wrist = V3{10, 0, 0}}));
      p.reach(L, {.at = {-0.13, 0.06, 0.1}, .space = "hips", .elbow = V3{1, -0.5, -0.1}, .roll = -80});
      p.arm(R, {.raise = -75 + 5 * s, .swing = 4 + 2 * sway, .twist = -6, .elbow = 13 + 16 * s, .shrug = -4 + 5 * s});
      p.fingers(L, 0.12).fingers(R, 0.4 + 0.35 * s);
      p.foot(L, {.x = 0.05, .z = -0.02, .yaw = 12}).foot(R, {.x = -0.09, .z = 0.09, .pitch = 5, .yaw = 22});
    }};
}

/** Folded round the blow, the arms and the legs left behind in front of it; then the feet are got under and behind, and the trunk thrown forward to stop. */
ClipDef knockedBack() {
  const auto y = borne(-0.05, -0.12, -0.33);
  const Curve fold = curve({{0, 0}, {0.07, 1.1}, {0.2, 1}, {0.34, 0.7}, {0.48, 0.25}, {0.62, 0}, {T.ends, 0}});
  const Curve brace = curve({{0, 0}, {0.34, 0}, {0.5, 0.6}, {0.63, 1}, {0.8, 0.8}, {1.2, 0}, {T.ends, 0}});
  const Curve back = curve({{0, 0}, {0.1, 0.15}, {0.3, 0.1}, {0.46, 0.07}, {0.6, 0.15}, {0.84, 0.06}, {1.1, 0}, {T.ends, 0}});
  const auto right = carried(2. / 60, T.lands, 0.24, {{0.14, -0.56}, {0.3, -0.14}}, {{0.14, 0.24, 1.4}, {0.3, 0.26, -1}});
  const auto left = carried(3. / 60, T.joins, -0.04, {{0.16, -0.68}, {0.34, -0.46}}, {{0.16, 0.34, 1.4}, {0.34, 0.3, -1.6}});
  return {.label = "Knocked back", .group = "Fight", .duration = T.ends, .loop = false, .speed = T.speed, .heading = 180, .travels = T.travels, .fine = true,
    .fn = [=](Pose& p, double t) {
      stand(p);
      const double f = fold(t), b = brace(t), late = fold(t - 0.04);
      const Step r = right(t), l = left(t);
      const V2 home = stepped(t, 55. / 60, 68. / 60, 0.06);
      const double on = pulse(t, 0, 0.05, T.lands, T.joins);
      p.hips(0.05 * pulse(t, 0.8, 0.92, 1.1, 1.24), y(t), -back(t), 2 * f + 12 * b, 6 * f - 10 * b, 0);
      p.spine(44 * f + 15 * b, -6 * f - 4 * b, 0);
      p.head(-22 * pulse(t, 0, 0.05, 0.08, 0.2) + 16 * late - 16 * b, 4 * b, 0);
      p.arm(L, mixArm(mixArm(REST, {.raise = -8, .fwd = 74, .twist = 0, .elbow = 12}, clamp(late, 0, 1)), {.raise = -4, .fwd = 50, .twist = 0, .elbow = 30}, clamp(b, 0, 1)));
      p.arm(R, mixArm(mixArm(REST, {.raise = -18, .fwd = 68, .twist = 0, .elbow = 18}, clamp(fold(t - 0.05), 0, 1)), {.raise = -20, .swing = -14, .twist = 0, .elbow = 40}, clamp(b, 0, 1)));
      p.fingers(both, lerp(0.45, 0.05, clamp(f + b, 0, 1)));
      p.foot(R, {.x = -0.07, .y = r.y + home[1], .z = -0.02 - r.way * (1 - home[0]), .pitch = -24 * on * (1 - smoothstep(0.3, T.lands, t)) + 26 * pulse(t, 0.3, T.lands, 0.86, 1.0), .yaw = 18 + 16 * b});
      p.foot(L, {.x = 0.07, .y = l.y + hopOver((t - 1.16) / 0.18, 0.03), .z = 0.02 - l.way * (1 - smoothstep(1.16, 1.34, t)), .pitch = -26 * on, .yaw = 18});
    }};
}

/** Had by the middle and gone: the head, the arms and the legs come after it; then a foot is thrown out in front and the trunk goes on over it. */
ClipDef pulledIn() {
  const auto y = borne(-0.05, -0.12, -0.3);
  const Curve drawn = curve({{0, 0}, {0.07, 1.1}, {0.2, 1}, {0.34, 0.7}, {0.47, 0.1}, {0.58, 0}, {T.ends, 0}});
  const Curve over = curve({{0, 0}, {0.36, 0}, {0.5, 0.5}, {0.64, 1}, {0.8, 0.75}, {1.2, 0}, {T.ends, 0}});
  const Curve ahead = curve({{0, 0}, {0.09, 0.12}, {0.3, 0.06}, {0.46, 0.04}, {0.6, 0.15}, {0.84, 0.05}, {1.1, 0}, {T.ends, 0}});
  const auto right = carried(2. / 60, T.lands, 0.26, {{0.14, -0.42}, {0.3, 0.12}}, {{0.14, 0.2, 1}, {0.3, 0.26, -0.6}});
  const auto left = carried(3. / 60, T.joins, -0.02, {{0.16, -0.7}, {0.36, -0.5}}, {{0.16, 0.2, 1}, {0.36, 0.24, -1}});
  return {.label = "Pulled in", .group = "Fight", .duration = T.ends, .loop = false, .speed = T.speed, .heading = 0, .travels = T.travels, .fine = true,
    .fn = [=](Pose& p, double t) {
      stand(p);
      const double d = drawn(t), o = over(t);
      const Step r = right(t), l = left(t);
      const V2 home = stepped(t, 55. / 60, 68. / 60, 0.06);
      const double arms = clamp(drawn(t - 0.03), 0, 1), wide = clamp(over(t - 0.04), 0, 1);
      p.hips(0.05 * pulse(t, 0.8, 0.92, 1.1, 1.24), y(t), ahead(t), 14 * d + 10 * o, 8 * o, 0);
      p.spine(-26 * d + 26 * o, -8 * o, 0);
      p.head(-26 * drawn(t - 0.03) + 14 * pulse(t, 0.42, 0.56, 0.6, 0.76) - 14 * o, 0, 0);
      p.arm(L, mixArm(mixArm(REST, {.raise = -18, .swing = -46, .twist = 0, .elbow = 14}, arms), {.raise = 0, .fwd = 52, .twist = 0, .elbow = 22}, wide));
      p.arm(R, mixArm(mixArm(REST, {.raise = -10, .swing = -40, .twist = 0, .elbow = 20}, arms), {.raise = -10, .fwd = 34, .twist = 0, .elbow = 30}, wide));
      p.fingers(both, lerp(0.45, 0.05, clamp(d + o, 0, 1)));
      p.foot(R, {.x = -0.07, .y = r.y + home[1], .z = -0.02 + r.way * (1 - home[0]), .pitch = 48 * pulse(t, 0, 0.06, 0.18, 0.34) - 12 * pulse(t, 0.3, 0.4, T.lands, 0.53), .yaw = 14});
      p.foot(L, {.x = 0.07, .y = l.y + hopOver((t - 1.16) / 0.18, 0.03), .z = 0.02 + l.way * (1 - smoothstep(1.16, 1.34, t)), .pitch = 52 * pulse(t, 0, 0.07, 0.34, T.joins - 0.02) + 20 * pulse(t, 0.5, T.joins, 1.0, 1.18), .yaw = 18});
    }};
}

List<ClipMark> thrown(Bone struck) { return {{0, "struck", struck}, {T.leaps, "leap", Hips}, {T.lands, "land", Hips}, {T.joins, "step", LeftFoot}, {68. / 60, "step", RightFoot}}; }

}  // namespace

const Named<ClipDef>& HURT() {
  static const Named<ClipDef> defs{{"HitBehind", hitBehind()}, {"HitSide", hitSide()}, {"Rooted", rooted()}, {"Dazed", dazed()}, {"WoundedStand", woundedStand()}, {"KnockedBack", knockedBack()}, {"PulledIn", pulledIn()}};
  return defs;
}

const Named<List<ClipMark>>& HURT_MARKS() {
  static const Named<List<ClipMark>> all{
    {"HitBehind", {{0, "struck", Chest}, {0.15, "step", RightFoot}, {0.67, "step", RightFoot}}},
    {"HitSide", {{0, "struck", Chest}, {0.15, "step", LeftFoot}, {0.67, "step", LeftFoot}}},
    {"KnockedBack", thrown(Chest)},
    {"PulledIn", thrown(Hips)},
  };
  return all;
}

}  // namespace fx::anim
