#include "downed.h"

#include "../core/math.h"
#include "handle.h"
#include "story.h"
#include "view.h"

/**
 * Down but alive: sat back on the ground with a pistol still up, dragging along backwards behind it, and brought back
 * on the feet by somebody or alone. `ReviveGive` and `ReviveTake` are one act of two: started together, with the one who
 * gives beside the one who is down (`REVIVE`), they have their hands on each other at the same moments.
 */
namespace fx::anim {
namespace {

/** A place of the world's, in metres whoever plays it, for a reach of that side (x to the figure's left). */
V3 spot(const Pose& p, Hand side, const V3& v) { return {((side == L ? 1 : -1) * v[0]) / p.size, v[1] / p.size, v[2] / p.size}; }

/**
 * Sat back on the seat and the left hand, the left leg out and no use, the right drawn up; the pistol ahead on one arm.
 * `b` the breath, `aim` 0..1 the pistol up on its target (0: down on the thigh), `kick` that of a shot.
 */
void down(Pose& p, double b = 0, double aim = 1, double kick = 0) {
  p.hips(0.01, -0.93, -0.36, -34 - 0.8 * b, 4, 3);
  p.spine(15 + 1.6 * b - 2 * kick, -4, -3);
  p.head(20 - 1.2 * b, 0, -2);
  p.arm(L, rest({.shrug = 12, .wrist = V3{-58, 0, 0}})).arm(R, rest({.shrug = 6 + 3 * kick}));
  p.reach(L, {.at = {0.33, 0.075, -0.68}, .space = "world", .elbow = {0.6, -0.2, -1}});
  view::hand(p, R, view::fr({-0.06, lerp(-0.42, -0.1, aim) + 0.03 * kick + 0.003 * b, lerp(0.34, 0.47, aim) - 0.04 * kick}, {lerp(0.35, 0, aim), lerp(-0.45, 0, aim) + 0.2 * kick, 1}), {0.7, -1, -0.1});
  p.fingers(R, 0.9, 0.46).fingers(L, 0.12);
  p.foot(L, {.x = 0.1, .z = 0.52, .pitch = -52, .yaw = 24});
  p.foot(R, {.x = -0.08, .z = 0.13, .pitch = 0, .yaw = 8});
}
/** Low over the feet, on the way up. */
void low(Pose& p) {
  p.hips(0, -0.5, -0.1, 34, 0, 0);
  p.spine(22, 0, 0);
  p.head(-14, 0, 0);
  p.arm(L, rest({.swing = 30})).arm(R, rest({.swing = 26}));
  p.fingers(both, 0.45);
  p.foot(L, {.x = 0.07, .z = 0.03, .pitch = 16, .yaw = 18});
  p.foot(R, {.x = -0.07, .z = -0.02, .yaw = 14});
}
void upright(Pose& p) {
  p.hips(0, -0.03, 0, 2, 0, 0);
  p.arm(L, REST).arm(R, REST);
  p.fingers(both, 0.45);
  p.foot(L, {.x = 0.06, .z = 0.02, .yaw = 18});
  p.foot(R, {.x = -0.06, .z = -0.02, .yaw = 14});
}
/** From down to standing: `a` over the feet, `b` straight. The pistol stays in the right hand. */
void rising(Pose& p, double a, double b) {
  mixPose(p, low, a);
  mixPose(p, upright, b);
}

/** The moments both of a revival have: the hand laid on, the needle in, out, hand in hand, on the way up, let go. */
constexpr struct { double on = 0.75, dose = 1.35, out = 1.95, grip = 2.75, pull = 2.95, stand = 4.05, off = 4.3, all = 4.9; } RV;
/** Where the two hands have each other, from the spot of the one who is down: metres, to its left, up, ahead. */
V3 clasp(double t) {
  const double k = smoothstep(RV.pull, RV.stand, t);
  return {0.32 - 0.02 * k, 0.6 + 0.45 * k, lerp(-0.12, 0.33, smoothstep(0, 0.55, k))};
}
/** A place of the one who is down as the one beside has it. */
V3 beside(const V3& v) { return {v[2] - REVIVE.ahead, v[1], REVIVE.left - v[0]}; }

}  // namespace

const Named<ClipDef>& DOWNED() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    d["DownFall"] = {.label = "Shot down, but alive", .group = "Fight", .duration = 1.35, .loop = false, .holds = true, .sized = true,
      .fn = [](Pose& p, double t) {
        // the legs go, the seat meets the ground, the hand is thrown back to catch the rest; then the pistol comes up
        const double k = dropped(t - 0.08, 0.62, 2.2), hit = clamp(1 - abs(t - 0.74) / 0.16, 0, 1), aim = smoothstep(0.8, 1.25, t);
        upright(p);
        mixPose(p, [](Pose& q) {
          q.hips(0, -0.42, -0.2, 6, 0, 3), q.spine(26, 0, 0), q.head(18, 0, 0);
          q.arm(L, rest({.raise = -50, .swing = -24, .elbow = 24})).arm(R, rest({.swing = 34, .elbow = 62}));
          q.foot(L, {.x = 0.09, .z = 0.1, .yaw = 20}), q.foot(R, {.x = -0.07, .z = 0.04, .yaw = 12});
        }, smoothstep(0, 0.4, t));
        mixPose(p, [&](Pose& q) { down(q, 0, aim); }, smoothstep(0.26, 0.74, t));
        p.hipsOffset.y = lerp(-0.03, -0.93, k);
        p.spine(15 + 12 * hit + 16 * pulse(t, 0, 0.18, 0.34, 0.7), -4 * k, -3 * k);
      }, .body = 0};

    d["DownAim"] = {.label = "Down, with a pistol", .group = "Ranged", .duration = 4, .loop = true, .sized = true,
      .fn = [](Pose& p, double, double u) { down(p, sin(u * TAU * 3), 1 - 0.05 * (1 + sin(u * TAU))); }, .body = 0};

    d["DownFire"] = {.label = "Fire, down", .group = "Ranged", .duration = 0.45, .loop = false, .sized = true,
      .works = {{.part = "trigger", .keys = {{0, 1}, {0.08, 1}, {0.18, 0}}}, {.part = "bolt", .keys = {{0, 0}, {0.034, 1}, {0.05, 1}, {0.1, 0}}}},
      .fn = [] {
        const Curve kick = curve({{0, 0}, {0.05, 1}, {0.16, 0.5}, {0.45, 0}});
        return [=](Pose& p, double t) { down(p, 0, 0.95, kick(t)); };
      }(), .body = 0};

    d["DownDrag"] = {.label = "Down, dragging along backwards", .group = "Move", .duration = 1.6, .loop = true, .speed = 0.3, .heading = 180, .sized = true,
      .fn = [](Pose& p, double, double u) {
        // the good leg shoves and the arm behind hauls; both stay on their spot of the ground while the body goes from
        // them, and are fetched one after the other. The other leg comes along on its heel
        constexpr double way = (0.3 * 1.6) / 0.9, STAND = 0.66;
        const auto step = [](double v) -> V2 {
          const double w = mod(mod(v, 1) + 1, 1);
          return w < STAND ? V2{w / STAND - 0.5, 0} : V2{0.5 - smoothstep(STAND, 1, w), sin((PI * (w - STAND)) / (1 - STAND))};
        };
        const auto [f, fy] = step(u);
        const auto [h, hy] = step(u + 0.42);
        const double shove = sin(u * TAU);
        down(p, 0, 1);
        const double g = way * STAND;
        p.hipsOffset.y += 0.012 * max(0, shove);
        p.spine(16 + 3 * shove, -4 + 3 * sin(u * TAU + 1), -3 + 3 * sin(u * TAU - 0.6));
        p.head(20 - 3 * shove, 3 * sin(u * TAU + 0.6), -2);
        p.reach(L, {.at = {0.33 + 0.03 * hy, 0.075 + 0.07 * hy, -0.72 + g * 0.9 * h}, .space = "world", .elbow = {0.6, -0.2, -1}});
        p.foot(R, {.x = -0.08, .y = 0.05 * fy, .z = 0.2 + g * f, .pitch = 8 * fy, .yaw = 8});
      }, .body = 0};

    d["DownRise"] = {.label = "Get up, from being down", .group = "Fight", .duration = 2.3, .loop = false, .sized = true,
      .fn = [](Pose& p, double t) {
        // the pistol let down, a shove off the hand behind, over the feet and up, the bad leg last
        const double over = smoothstep(0.55, 1.25, t), rise = smoothstep(1.2, 2.05, t);
        down(p, 0, 1 - smoothstep(0, 0.4, t));
        p.spine(15 + 14 * pulse(t, 0.3, 0.6, 0.9, 1.3), -4, -3);
        p.foot(L, {.x = 0.1, .y = 0.05 * pulse(t, 0.35, 0.5, 0.62, 0.8), .z = lerp(0.52, 0.03, smoothstep(0.35, 0.8, t)), .pitch = lerp(-52, 0, smoothstep(0.35, 0.7, t)), .yaw = 24});
        rising(p, over, rise);
        p.reachOver(L, {.at = {0.33, 0.075, -0.68}, .space = "world", .elbow = {0.6, -0.2, -1}, .mix = 1 - smoothstep(0.75, 1.05, t)});
      }, .body = 0};

    d["ReviveTake"] = {.label = "Brought back on the feet", .group = "Act", .duration = RV.all, .loop = false, .with = {{"ReviveGive", REVIVE.left, REVIVE.ahead, REVIVE.yaw}}, .sized = true,
      .fn = [](Pose& p, double t) {
        const double eased = smoothstep(0.1, 0.7, t), sting = pulse(t, RV.dose - 0.02, RV.dose + 0.06, RV.dose + 0.2, RV.out), better = smoothstep(RV.out, RV.grip, t), over = smoothstep(RV.pull, 3.55, t), rise = smoothstep(3.45, RV.stand + 0.1, t);
        // the pistol down on the thigh, the face to the one who has come; the needle; a hand held up, and pulled up by it
        down(p, 0.6 * sin(t * 5) * (1 - better), 1 - smoothstep(0.05, 0.6, t));
        p.spine(15 - 7 * eased + 9 * sting + 9 * better, -4 + 8 * eased, -3);
        p.head(20 - 6 * eased + 8 * sting, 38 * eased, -2 - 4 * eased);
        p.foot(L, {.x = 0.1, .y = 0.05 * pulse(t, 2.3, 2.5, 2.65, 2.85), .z = lerp(0.52, 0.05, smoothstep(2.3, 2.85, t)), .pitch = lerp(-52, 0, smoothstep(2.3, 2.7, t)), .yaw = 24});
        rising(p, over, rise);
        const double look = 1 - smoothstep(RV.off, RV.all - 0.1, t);
        if (over > 0) p.head(lerp(14, 0, rise), 38 * look, 0);
        p.reachOver(L, {.at = spot(p, L, clasp(t)), .space = "world", .point = "grip", .elbow = {1, -0.8, -0.6}, .roll = 20, .mix = pulse(t, 2.4, RV.grip, RV.off, RV.all - 0.1)});
        p.fingers(L, lerp(0.12, 0.75, pulse(t, RV.grip - 0.1, RV.grip + 0.06, RV.off - 0.04, RV.off + 0.1)));
      }, .body = 0};

    d["ReviveGive"] = {.label = "Bring somebody back on the feet", .group = "Act", .duration = RV.all, .loop = false, .with = {{"ReviveTake", 0.14, 0.68, 90}}, .sized = true,
      .fn = [](Pose& p, double t) {
        // down on the right knee beside them, a hand laid on them; the injector to the chest; then hand in hand, and up
        const double kneel = smoothstep(0.05, 0.62, t) * (1 - smoothstep(RV.pull + 0.1, RV.stand, t)), lean = pulse(t, 0.4, 0.8, RV.grip, RV.stand - 0.2), dose = pulse(t, RV.dose - 0.35, RV.dose, RV.out, RV.out + 0.3), pull = pulse(t, RV.pull, RV.pull + 0.3, RV.stand - 0.2, RV.off);
        upright(p);
        mixPose(p, [](Pose& q) {
          q.hips(-0.01, -0.515, 0.02, 14, 0, 0), q.spine(16, 0, 0), q.head(16, 0, 0);
          q.foot(L, {.x = 0.03, .z = 0.44, .yaw = 8}), q.foot(R, {.x = -0.03, .z = -0.6, .pitch = 75, .yaw = 4});
        }, kneel);
        p.spine(16 * kneel + 12 * lean - 16 * pull, -20 * lean + 8 * pull, 0);
        p.head(16 * kneel - 4 * pull, lerp(0, -8, lean) + 10 * pull, 0);
        const V3 shoulder = beside({0.16, 0.42, -0.34}), chest = beside({0.09, 0.6, -0.46}), pouch = {-0.24, 0.6, 0.3};
        // (the arms hang from a chest that is bent over: down, not back)
        p.arm(L, rest({.swing = -5 + 42 * kneel})).arm(R, rest({.swing = -5 + 46 * kneel}));
        p.reach(L, {.at = spot(p, L, shoulder), .space = "world", .elbow = {0.8, -1, 0}, .roll = -40, .mix = pulse(t, 0.35, RV.on, 2.3, 2.8)});
        p.reachOver(L, {.at = spot(p, L, beside(clasp(t))), .space = "world", .point = "grip", .elbow = {0.6, -1, -0.2}, .roll = 20, .mix = pulse(t, 2.35, RV.grip, RV.off, RV.all - 0.1)});
        p.reach(R, {.at = spot(p, R, mix3(pouch, chest, dose)), .space = "world", .elbow = {0.9, -0.6, -0.4}, .roll = -30, .mix = pulse(t, 0.45, 0.85, 2.3, 2.6)});
        p.fingers(L, lerp(0.2, 0.75, pulse(t, RV.grip - 0.1, RV.grip + 0.06, RV.off - 0.04, RV.off + 0.1))).fingers(R, lerp(0.45, 0.8, pulse(t, 0.6, 0.85, 2.15, 2.4)));
      }, .body = 0};
    return d;
  }();
  return all;
}

const Named<List<ClipMark>>& DOWNED_MARKS() {
  static const Named<List<ClipMark>> all{
    {"DownFall", {{0, "struck", Chest}, {0.7, "land", Hips}}},
    {"DownFire", {{0, "launch", RightHand}}},
    {"DownDrag", {{1.55, "step", RightFoot}}},
    {"DownRise", {{0.72, "step", LeftFoot}}},
    {"ReviveGive", {{RV.on, "reach", LeftHand}, {0.8, "take", RightHand}, {RV.dose, "reach", RightHand}, {RV.out, "release", RightHand}, {2.3, "stow", RightHand}, {RV.grip, "reach", LeftHand}, {RV.off, "release", LeftHand}}},
    {"ReviveTake", {{RV.dose, "struck", Chest}, {RV.grip, "reach", LeftHand}, {2.77, "step", LeftFoot}, {RV.off, "release", LeftHand}}},
  };
  return all;
}

}  // namespace fx::anim
