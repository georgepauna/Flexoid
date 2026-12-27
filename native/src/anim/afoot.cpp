#include "afoot.h"

#include "../core/math.h"
#include "going.h"
#include "manner.h"
#include "story.h"
#include "weight.h"

/**
 * The other ways of going on foot: backwards and sideways, low, lame, dragging a leg, with a load, against one. Their legs
 * are those of `going.cpp` (a foot on the ground that cannot slide, a leg in the air that is swung by its joints), each with a
 * row of its own; what the body does over them is said here.
 */
namespace fx::anim {
namespace {

/** A row of the walk at a speed, with what is different about this one. */
template <class F> Going row(double speed, F&& change) { return but(goingAt(Way::walk, speed), change); }

/** A walk's legs with a body of its own put over them: written after the walk's, so that what is not said stays. */
PoseFn over(const Going& g, PoseFn body, double rounds = 1) {
  const PoseFn walk = going(g);
  return [=](Pose& p, double t, double u) {
    walk(p, t, mod(u * rounds, 1));
    body(p, t, u);
  };
}

/** The two feet of a row (the right half a stride on), at a stance's width. `u`: how far on in the stride. */
void feet(Pose& p, const Moves& moves, double u, double wide, double yaw) {
  for (Hand side : {L, R}) {
    const double s = side == L ? 1 : -1, by = side == L ? 0 : 0.5;
    const auto [y, z, pitch] = moves.foot(u + by);
    p.foot(side, {.x = s * wide, .y = y, .z = z, .pitch = pitch, .yaw = yaw});
  }
}

/** Sideways, `dir` +1 to the left: a shuffle. The leading foot reaches, the weight is pushed after it off the other, and that one closes up. */
PoseFn strafe(int dir) {
  constexpr double ST = 0.56, T = 0.8, far = (0.77 * ST * T) / LEG, mid = 0.245;
  const auto xs = strideThrown(ST, far / 2, far / 2, 0.16, 0.2);
  const Curve lead = curve({{0, 0}, {ST, 0}, {0.7, 0.055}, {0.84, 0.06}, {0.95, 0.016}}, true), after = curve({{0, 0}, {ST, 0}, {0.68, 0.06}, {0.8, 0.05}, {0.93, 0.012}}, true);
  // the leading foot comes down on the inside of its ball; the other pushes off its toes
  const Curve landing = curve({{0, 7}, {0.09, 0}, {ST - 0.06, 0}, {0.7, 13}, {0.9, 10}}, true), push = curve({{0, 5}, {0.08, 0}, {0.34, 0}, {ST, 34}, {0.68, 38}, {0.86, 14}}, true);
  return [=](Pose& p, double, double u) {
    const double a = u * TAU;
    // low where the feet are apart, up where they meet; the hips go ahead of the chest, and the chest catches them up
    const double apart = cos(a - 0.65), gone = sin(a + 0.35), after1 = sin(a - 0.35);
    p.hips(dir * (0.012 + 0.03 * gone), -0.135 - 0.028 * apart, -0.02, 11 + 2 * apart, dir * (7 + 3 * gone), -dir * (2 + 3.5 * gone));
    p.spine(8 + 2.5 * cos(a - 1.1), -dir * (7 + 3 * after1), dir * (3.5 * after1 - 1));
    p.head(-14 - 2 * cos(a - 1.1), dir * 3, -dir * 0.6 * after1);
    // hands up and ready, thrown out a little as the feet part and gathered in again as they close
    const Hand front = dir > 0 ? L : R, back = dir > 0 ? R : L;
    const double open = cos(a - 1.2);
    for (Hand side : {L, R}) {
      const double k = side == front ? 1 : 0.6;
      p.arm(side, {.raise = -63 + 7 * k * open, .swing = 16 + 3 * open, .twist = 10, .elbow = 82 - 9 * k * cos(a - 1.6), .shrug = 3 + 1.5 * open});
    }
    p.fingers(both, 0.6);
    p.foot(front, {.x = dir * mid + dir * xs(u), .y = lead(u), .z = dir > 0 ? 0.05 : -0.03, .pitch = landing(u), .yaw = 14});
    p.foot(back, {.x = -dir * mid + dir * xs(u + 0.5), .y = after(u + 0.5), .z = dir > 0 ? -0.03 : 0.05, .pitch = push(u + 0.5), .yaw = 8});
  };
}

}  // namespace

const Named<ClipDef>& AFOOT() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    d["WalkBack"] = {.label = "Walk back", .group = "Move", .duration = 1.1, .loop = true, .speed = 0.76, .heading = 180, .paced = true,
      .fn = [] {
        // a walk run the other way, which is what walking backwards is: the leg reaches behind, its toes come down first and
        // the weight is let back onto the heel; the foot in front goes off that. Shorter and lower than a walk, and careful
        const Going g = fitted(row(0.76, [](Going& r) {
          r.time = 1.1, r.down = 0.64, r.ahead = 0.42, r.ride = -0.045, r.sink = 0.014, r.sway = 0.04, r.list = 3;
          r.lean = {5, 3}, r.heel = {-9, 0.7, 25, 0}, r.thigh = {0, 0, 0, 0, 12, 28, 25}, r.knee = {0, 0, 0, 0, 54, 34, 10}, r.turn = {6, 8};
        }));
        const auto at = legs(g);
        return [=](Pose& p, double, double u) {
          const double a = u * TAU, back = g.down - u;
          const Moves moves = at(paceOf(p.manner));
          const HipsAt h = moves.hips(back);
          p.hips(h.x, h.y, 0, 5, h.yaw, h.roll);
          p.spine(4 + 1.2 * cos(2 * a - 0.8), -h.yaw - 7 * cos(a - 0.2), -1.3 * h.roll);
          // over the shoulder a little, to the side of the leg that reaches: nobody goes backwards without wondering what is there
          p.head(-6, 7 * cos(a - 0.2) + 7, 0.3 * h.roll);
          for (Hand side : {L, R}) {
            const double s = side == L ? 1 : -1, go = s * cos(a - 0.1);
            p.arm(side, {.raise = -70, .swing = 6 + 13 * go, .twist = -6, .elbow = 30 + 7 * s * cos(a - 0.6), .shrug = 1.5 * go, .wrist = {4 * s * cos(a - 1), 0, 0}});
          }
          p.fingers(both, 0.4);
          feet(p, moves, back, 0.045 + 0.03 * p.manner.heavy, 11);
        };
      }()};

    d["StrafeLeft"] = {.label = "Strafe left", .group = "Move", .duration = 0.8, .loop = true, .speed = 0.77, .heading = 90, .fn = strafe(1)};
    d["StrafeRight"] = {.label = "Strafe right", .group = "Move", .duration = 0.8, .loop = true, .speed = 0.77, .heading = -90, .fn = strafe(-1)};

    d["Sneak"] = {.label = "Sneak", .group = "Move", .duration = 1.5, .loop = true, .speed = 0.63, .paced = true,
      .fn = [] {
        // down on bent legs: the foot is picked up high and folded under, reaches, feels the ground with its ball, and only
        // then has the weight let down onto it
        const auto at = legs(fitted(row(0.63, [](Going& r) {
          r.time = 1.5, r.down = 0.62, r.ahead = 0.46, r.ride = -0.255, r.sink = 0.05, r.sway = 0.05, r.list = 3.5;
          r.lean = {22, 18}, r.heel = {11, 0.5, 40, 0}, r.thigh = {0, 0, 0, 0, 40, 74, 66}, r.knee = {0, 0, 0, 0, 104, 96, 62}, r.turn = {9, 13};
        })));
        return [=](Pose& p, double, double u) {
          const Moves moves = at(paceOf(p.manner));
          const HipsAt h = moves.hips(u);
          const double a = u * TAU;
          p.hips(h.x, h.y, -0.01, 22, h.yaw, h.roll);
          // the back goes down with the weight and comes up as the next foot feels its way
          p.spine(20 + 3 * cos(2 * a - 1.2), -h.yaw + 12 * cos(a - 0.25), -1.4 * h.roll);
          // the head level and searching, on one side and then on the other, before the weight goes there
          p.head(-37 - 2.5 * cos(2 * a - 1.2), 24 * sin(a + 0.9) - 10 * cos(a - 0.25), 0.4 * h.roll);
          // hands held out in front, feeling the way: the forearms a moment behind the upper arms, and not quite alike
          const double sw = cos(a), lag = cos(a - 0.5), last = cos(a - 0.95);
          p.arm(L, {.raise = -50, .swing = 36 - 16 * sw, .twist = 10, .elbow = 84 + 9 * lag, .shrug = 5 + 2 * sw, .wrist = {-18 - 9 * last, 0, 0}});
          p.arm(R, {.raise = -52, .swing = 33 + 14 * sw, .twist = 10, .elbow = 88 - 8 * lag, .shrug = 5 - 2 * sw, .wrist = {-18 + 9 * last, 0, 0}});
          p.fingers(both, 0.3);
          feet(p, moves, u, 0.05 + 0.03 * p.manner.heavy, 10);
        };
      }()};

    d["Stroll"] = {.label = "Stroll", .group = "Move", .duration = 3.2, .loop = true, .speed = 0.6, .paced = true,
      .fn = [] {
        // two strides of an idle walk to one look about
        const Going g = row(0.6, [](Going& r) { r.time = 1.6, r.sway = 0.052, r.list = 4.6; });
        const Curve look = curve({{0, 0}, {0.1, 3}, {0.24, 21}, {0.4, 20}, {0.52, 2}, {0.62, -3}, {0.75, -17}, {0.88, -15}}, true);
        return over(g, [=](Pose& p, double, double u) {
          const double a = u * 2 * TAU, to = look(u), over1 = cos(a - 1.1 * TAU * g.down * 0.5);
          // the chest out and the weight a little back, the hips rolling as they like; the head goes where the eyes do, and the chest a little of the way
          p.spine(-5 + 1.3 * cos(2 * a - 1), 10 * cos(a - 0.15) + 0.25 * to, -6 * over1);
          p.head(-2, 0.75 * to - 6 * cos(a - 0.15), 2 * over1);
          // the hands behind the back: the left lying in the small of it, the right holding that wrist
          p.arm(L, rest({.shrug = -2 + 1.5 * over1}));
          p.arm(R, rest({.shrug = -2 - 1.5 * over1}));
          p.reach(L, {.at = {-0.03, 0.035, -0.15}, .space = "hips", .elbow = {1, -0.2, -0.7}, .roll = -60});
          p.reach(R, {.at = {-0.045, 0.075, -0.185}, .space = "hips", .elbow = {1, -0.2, -0.7}, .roll = -40});
          p.fingers(L, 0.45).fingers(R, 0.75);
        }, 2);
      }()};

    d["March"] = {.label = "March", .group = "Move", .duration = 1, .loop = true, .speed = 1.2, .paced = true,
      .fn = [] {
        // the leg thrown out straight and low, the heel struck down; the trunk upright and square, the hips hardly rolling, the eyes to the front
        const Going g = row(1.2, [](Going& r) {
          r.time = 1, r.down = 0.6, r.ride = -0.014, r.sink = 0.017, r.list = 2.6, r.sway = 0.024;
          r.thigh = {26, 1, 0, 0, 14, 33, 30}, r.knee = {3, 34, 0, 0, 50, 15, 2}, r.heel = {-17, 0.62, 52, 2}, r.lean = {1, -2}, r.turn = {6, 9};
        });
        return over(g, [](Pose& p, double, double u) {
          const double a = u * TAU, sw = cos(a - 0.05), up = 1.5 * cos(2 * a - 0.9);
          p.spine(-4 + 0.6 * up, 15 * cos(a - 0.1), -2.2 * cos(a - 1.1 * TAU * 0.3));
          p.head(3 - 0.6 * up, -9 * cos(a - 0.1), 0);
          // the arms swung straight from the shoulder, to the height of the belt in front, the fists shut; each is held an instant at its height
          const double hard = 1.12 * sw - 0.12 * cos(3 * a);
          p.arm(L, {.raise = -79, .swing = 6 - 35 * hard, .twist = -8, .elbow = 6 + 7 * max(0, -sw), .shrug = -2 * sw});
          p.arm(R, {.raise = -79, .swing = 6 + 35 * hard, .twist = -8, .elbow = 6 + 7 * max(0, sw), .shrug = 2 * sw});
          p.fingers(both, 0.9);
        });
      }()};

    d["Carry"] = {.label = "Carry", .group = "Move", .duration = 1.1, .loop = true, .speed = 0.96, .paced = true,
      .fn = [] {
        // a load held against the belly: leaning back from it, short careful steps on knees that give under it
        const Going g = row(0.96, [](Going& r) {
          r.time = 1.1, r.down = 0.64, r.ride = -0.036, r.sink = 0.026, r.sway = 0.046, r.list = 4;
          r.thigh = {23, 2, 0, 0, 14, 29, 26}, r.knee = {10, 40, 0, 0, 56, 33, 8}, r.heel = {-11, 0.6, 46, 2}, r.lean = {-3, -7};
        });
        return over(g, [](Pose& p, double, double u) {
          const double a = u * TAU, give = cos(2 * a - 1.1);
          p.spine(-9 + 2 * give, 5 * cos(a - 0.15), -5 * cos(a - 0.34 * TAU));
          p.head(8 - 1.5 * give, -2 * cos(a - 0.15), 1.5 * cos(a - 0.34 * TAU));
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 5 - 1.5 * give, .wrist = V3{18, 0, 0}}));
            // the load comes down on the arms a moment after each foot does
            p.reach(side, {.at = {0.15, -0.13 - 0.014 * cos(2 * a - 1.7), 0.31}, .elbow = {0.8, -1, -0.1}, .roll = 35});
          }
          // flat on its sides
          p.fingers(both, 0.12);
        });
      }()};

    d["Push"] = {.label = "Push", .group = "Move", .duration = 1.2, .loop = true, .speed = 0.7, .paced = true,
      .fn = [] {
        // the whole weight behind two straight arms: each step is a shove, the hips sinking as the foot takes hold and driven
        // up and in as the leg behind goes out straight, the back rounding with it
        constexpr double Z = -0.13;
        const auto at = legs(fitted(row(0.7, [](Going& r) {
          r.time = 1.2, r.down = 0.63, r.ahead = 0.24, r.ride = -0.175, r.sink = 0.036, r.sway = 0.032, r.list = 2.5;
          r.lean = {32, 12}, r.heel = {9, 0.3, 54, 0}, r.thigh = {0, 0, 0, 0, 34, 74, 64}, r.knee = {0, 0, 0, 0, 96, 100, 66}, r.turn = {6, 6};
        }), Z), Z);
        return [=](Pose& p, double, double u) {
          const Moves moves = at(paceOf(p.manner));
          const HipsAt h = moves.hips(u);
          const double a = u * TAU, drive = cos(2 * a - 1.1);
          p.hips(h.x, h.y, Z - 0.014 * drive, 32 + 2 * drive, h.yaw, h.roll);
          p.spine(12 + 3.5 * drive, -h.yaw + 3 * cos(a - 0.2), -h.roll);
          p.head(-31 - 3 * drive, 0, 0);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 8 + 2.5 * drive, .wrist = V3{-70, 0, 0}}));
            p.reach(side, {.at = {0.16, -0.02 + 0.01 * cos(2 * a), 0.67}, .space = "body", .elbow = {1, -0.5, 0}, .roll = -80});
          }
          p.fingers(both, 0.05);
          feet(p, moves, u, 0.055, 8);
        };
      }()};

    d["Pull"] = {.label = "Pull", .group = "Move", .duration = 1.3, .loop = true, .speed = 0.58, .heading = 180, .paced = true,
      .fn = [] {
        // dragging a load backwards: hanging off it on straight arms, a heel dug in behind and the leg shoving off it
        constexpr double Z = -0.12;
        const Going g = fitted(row(0.58, [](Going& r) {
          r.time = 1.3, r.down = 0.65, r.ahead = 0.72, r.ride = -0.2, r.sink = 0.04, r.sway = 0.034, r.list = 3;
          r.lean = {-16, 4}, r.heel = {-15, 0.72, 18, 0}, r.thigh = {0, 0, 0, 0, 40, 58, 52}, r.knee = {0, 0, 0, 0, 82, 74, 48}, r.turn = {6, 6};
        }), Z);
        const auto at = legs(g, Z);
        return [=](Pose& p, double, double u) {
          const double a = u * TAU, back = g.down - u, heave = cos(2 * a - 1.0);
          const Moves moves = at(paceOf(p.manner));
          const HipsAt h = moves.hips(back);
          p.hips(h.x, h.y, Z - 0.02 * heave, -16 - 3 * heave, h.yaw, h.roll);
          p.spine(5 - 4 * cos(2 * a - 1.5), -h.yaw - 5 * cos(a - 0.2), -1.2 * h.roll);
          p.head(9 + 3 * heave, 4 * cos(a - 0.2), 0);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 8 - 3 * heave}));
            p.reach(side, {.at = {0.1, -0.2 + 0.01 * cos(2 * a), 0.6}, .space = "body", .elbow = {0.4, -1, 0}});
          }
          p.fingers(both, 1);
          feet(p, moves, back, 0.075, 14);
        };
      }()};

    d["Drag"] = {.label = "Drag", .group = "Move", .duration = 1.5, .loop = true, .speed = 0.5, .heading = 180, .with = {{"Dragged", 0, DRAGGED, 0}}, .paced = true,
      .fn = [] {
        // bent over a weight that lies on the ground and going backwards with it, a heave to a step: the hips well back,
        // the hands low on it out ahead of the knees, the arms straight
        constexpr double Z = -0.24;
        const Going g = fitted(row(0.5, [](Going& r) {
          r.time = 1.5, r.down = 0.66, r.ahead = 0.6, r.ride = -0.19, r.sink = 0.04, r.sway = 0.036, r.list = 3;
          r.lean = {30, 26}, r.heel = {-10, 0.7, 20, 0}, r.thigh = {0, 0, 0, 0, 36, 54, 46}, r.knee = {0, 0, 0, 0, 84, 76, 46}, r.turn = {6, 6};
        }), Z);
        const auto at = legs(g, Z);
        return [=](Pose& p, double, double u) {
          const double a = u * TAU, back = g.down - u, heave = cos(2 * a - 0.9), after = cos(2 * a - 1.4);
          const Moves moves = at(paceOf(p.manner));
          const HipsAt h = moves.hips(back);
          p.hips(h.x, h.y, Z - 0.022 * heave, 30 - 6 * heave, h.yaw, h.roll);
          p.spine(26 - 4 * after, -h.yaw - 6 * cos(a - 0.2), -1.2 * h.roll);
          p.head(-19 + 4 * after, 7 * sin(a), 0);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 8 - 3 * heave}));
            p.reach(side, {.at = {0.1, 0.52 + 0.018 * heave, 0.45 - 0.03 * heave}, .space = "world", .elbow = {0.4, -1, 0}});
          }
          p.fingers(both, 1);
          feet(p, moves, back, 0.095, 14);
        };
      }()};
    d["Dragged"] = {.label = "Dragged along by the collar, limp", .group = "Act", .duration = 1.5, .loop = true, .speed = 0.5, .heading = 180, .with = {{"Drag", 0, -DRAGGED, 0}},
      .fn = [](Pose& p, double, double u) {
        // on the seat of the trousers with the back held off the ground by the collar, going up a little and on with each of the
        // heaves of whoever pulls; the head hangs, an arm trails either side with the back of its hand on the ground, the legs after
        // it all on their heels, one turned out further than the other
        const double a = u * TAU, heave = cos(2 * a - 0.9), after = cos(2 * a - 1.5), last = cos(2 * a - 2.3);
        p.hips(0.008 * sin(a), -0.99 + 0.006 * after, 0.1 - 0.018 * after, -50 + 2.2 * heave, 2 * sin(a - 0.3), 1.5 * sin(a - 0.3));
        p.spine(16 - 2 * after, 2 * sin(a - 0.8), 2 * sin(a - 0.8));
        p.head(52 - 6 * last, 16 + 5 * sin(a - 1.2), 20 + 6 * sin(a - 1.2));
        for (Hand side : {L, R}) {
          const bool left = side == L;
          const double s = left ? 1 : -1, sway = sin(a - 1 - 0.4 * s);
          p.arm(side, rest({.shrug = 12 + 2 * heave, .wrist = V3{-14, 0, 0}}));
          p.reach(side, {.at = {(left ? 0.4 : 0.35) + 0.012 * sway, 0.05, (left ? 0.1 : 0.2) - 0.02 * last}, .space = "world", .elbow = {0.5, 0.2, -1}, .roll = left ? 70.0 : 50.0});
          p.foot(side, {.x = s * (left ? 0.17 : 0.1) + 0.012 * sway, .y = 0.02, .z = (left ? 1.01 : 1.04) - 0.016 * last, .pitch = left ? -52.0 : -60.0, .yaw = left ? 36.0 : 24.0});
        }
        p.fingers(both, 0.32);
      }, .body = 0};

    d["Limp"] = {.label = "Limp", .group = "Move", .duration = 1.3, .loop = true, .speed = 0.54, .paced = true,
      .fn = [] {
        // the bad leg is on the ground for as short a time as it can be and takes a short stiff step, thrown round from the
        // hip; the good one then has to catch the body, and carries it for as long as it can
        constexpr double LAND = 0.62, DOWN = 0.42, far = (0.54 * DOWN * 1.3) / LEG;
        const auto good = legs(fitted(row(0.54, [](Going& r) {
          r.time = 1.3, r.down = 0.69, r.ahead = 0.5, r.ride = -0.05, r.sink = 0.02;
          r.lean = {8, 12}, r.heel = {-12, 0.66, 40, 0}, r.thigh = {0, 0, 0, 0, 16, 34, 30}, r.knee = {0, 0, 0, 0, 60, 34, 12};
        })));
        const auto bad = strideThrown(DOWN, 0.52 * far, 0.48 * far, 0.2, 0.22);
        const Curve off = curve({{0, 0}, {DOWN, 0}, {0.6, 0.045}, {0.82, 0.035}, {0.95, 0.008}}, true), toes = curve({{0, 0}, {0.3, 0}, {DOWN, 16}, {0.56, 18}, {0.8, 2}, {0.95, -3}}, true);
        return [=](Pose& p, double, double u) {
          const double a = u * TAU, v = mod(u + 1 - LAND, 1), k = paceOf(p.manner);
          // on it: a wince that takes the shoulders up; off it: the drop onto the good leg
          const double on = pulse(v, 0.0, 0.14, 0.24, 0.42), drop = pulse(mod(u + 0.08, 1), 0, 0.17, 0.2, 0.5), hike = pulse(u, 0.1, 0.32, 0.42, 0.64);
          p.hips(0.042 * cos(a - 1.9) + 0.004, -0.052 - 0.034 * drop + 0.012 * hike, 0.012 * on - 0.008, 8 + 3 * drop, 7 * cos(a - 2.6), 6 * on - 5 * hike);
          p.spine(11 + 4 * drop, -11 * cos(a - 2.8), -8 * on + 5 * hike);
          p.head(9 - 5 * drop + 3 * on, 4 * cos(a - 2.8), -4 * on);
          p.arm(L, {.raise = -58 + 17 * on, .swing = 14 * cos(a - 2.4), .twist = -8, .elbow = 38 + 12 * drop, .shrug = 5 * on});
          p.arm(R, rest({.shrug = 7 * on, .wrist = V3{20, 0, 0}}));
          p.reach(R, {.at = {0.15, -0.12, 0.1}, .space = "hips", .elbow = {1, -0.4, -0.5}});
          p.fingers(L, 0.4).fingers(R, 0.3);
          const auto [ly, lz, lp] = good(k).foot(u);
          p.foot(L, {.x = 0.045, .y = ly, .z = lz, .pitch = lp, .yaw = 9});
          p.foot(R, {.x = -0.075 - 0.05 * hike, .y = off(v), .z = k * bad(v), .pitch = toes(v), .yaw = 26});
        };
      }()};

    d["Wounded"] = {.label = "Walk wounded", .group = "Move", .duration = 1.5, .loop = true, .speed = 0.42, .paced = true,
      .fn = [] {
        // bent over the hurt on the right, the left hand pressed flat to it and the right arm hanging; short flat steps
        const auto at = legs(fitted(row(0.42, [](Going& r) {
          r.time = 1.5, r.down = 0.69, r.ahead = 0.44, r.ride = -0.065, r.sink = 0.018, r.sway = 0.036, r.list = 3;
          r.lean = {13, 19}, r.heel = {-5, 0.7, 30, 0}, r.thigh = {0, 0, 0, 0, 16, 28, 24}, r.knee = {0, 0, 0, 0, 48, 34, 18}, r.turn = {4, 4};
        })));
        return [=](Pose& p, double, double u) {
          const double a = u * TAU;
          const Moves moves = at(paceOf(p.manner));
          const HipsAt h = moves.hips(u);
          // the right foot coming down jars the hurt side: the body gives over it and is gathered up again
          const double jar = pulse(mod(u + 0.5, 1), 0, 0.11, 0.2, 0.46), sway = cos(a - 1.7);
          p.hips(h.x - 0.012, h.y - 0.032 * jar, 0, 13 + 2 * jar, h.yaw, -4 + h.roll - 3 * jar);
          p.spine(18 + 6 * jar, -h.yaw - 5 + 5 * cos(a - 0.3), -7 - 5 * jar - 3 * sway);
          p.head(6 + 8 * jar, 3, -4 + 2 * sway);
          p.arm(L, rest({.shrug = 5 + 4 * jar, .wrist = V3{10, 0, 0}}));
          p.reach(L, {.at = {-0.13, 0.06, 0.1}, .space = "hips", .elbow = {1, -0.5, -0.1}, .roll = -80});
          p.arm(R, {.raise = -74 + 4 * jar, .swing = -2 + 10 * cos(a - 0.6), .twist = -6, .elbow = 14 + 6 * cos(a - 1.1), .shrug = -4});
          p.fingers(L, 0.12).fingers(R, 0.4);
          feet(p, moves, u, 0.055, 12);
        };
      }()};

    d["Shamble"] = {.label = "Shamble", .group = "Move", .duration = 1.8, .loop = true, .speed = 0.33, .paced = true,
      .fn = [] {
        // the undead walk: the body falls forward and the left foot is thrown out under it, too late; it hangs there, and the
        // right one is hauled after it by the hip with its toes along the ground. The arms and the head go where that leaves them
        const auto step = legs(fitted(row(0.33, [](Going& r) {
          r.time = 1.8, r.down = 0.7, r.ahead = 0.52, r.ride = -0.07, r.sink = 0.02;
          r.lean = {8, 14}, r.heel = {4, 0.75, 34, 0}, r.thigh = {0, 0, 0, 0, 20, 36, 30}, r.knee = {0, 0, 0, 0, 56, 40, 16};
        })));
        constexpr double far = (0.33 * 0.62 * 1.8) / LEG;
        const auto haul = stride(0.62, 0.42 * far, 0.58 * far, {{0.76, -0.5 * far}, {0.92, 0.36 * far}});
        const Curve toes = curve({{0, 0}, {0.42, 0}, {0.62, 30}, {0.76, 40}, {0.92, 12}}, true);
        return [=](Pose& p, double, double u) {
          const double a = u * TAU, v = mod(u + 0.5, 1), k = paceOf(p.manner), fall = pulse(mod(u + 0.24, 1), 0, 0.24, 0.27, 0.6), drag = pulse(u, 0.1, 0.26, 0.36, 0.56);
          p.hips(0.05 * cos(a - 1.7), -0.066 - 0.042 * fall, 0.018 * fall, 8 + 5 * fall, 9 * cos(a - 2.7), 7 * cos(a - 1.9) - 3 * drag);
          p.spine(12 + 7 * fall, -13 * cos(a - 3.1), -10 * cos(a - 2.2));
          // the head hangs to one side and rolls after the shoulders
          p.head(8 + 10 * pulse(mod(u + 0.16, 1), 0, 0.26, 0.3, 0.7), 8 * cos(a - 3.6), 21 + 7 * cos(a - 2.9));
          p.arm(L, {.raise = -14 + 9 * cos(a - 2.6), .fwd = 72, .twist = 0, .elbow = 22 + 8 * cos(a - 3.2), .shrug = 4 * cos(a - 2.6), .wrist = {44 + 14 * cos(a - 3.7), 0, 0}});
          p.arm(R, {.raise = -34 - 10 * cos(a - 2.9), .fwd = 64, .twist = 0, .elbow = 42 + 10 * cos(a - 0.6), .shrug = -4 * cos(a - 2.6), .wrist = {50 + 14 * cos(a - 1), 0, 0}});
          p.fingers(both, 0.3);
          const auto [ly, lz, lp] = step(k).foot(u);
          p.foot(L, {.x = 0.06, .y = ly, .z = lz, .pitch = lp, .yaw = 14});
          p.foot(R, {.x = -0.085, .y = 0, .z = k * haul(v), .pitch = toes(v), .yaw = lerp(-8, 24, pulse(v, 0.5, 0.7, 0.9, 1))});
        };
      }()};
    return d;
  }();
  return all;
}

}  // namespace fx::anim
