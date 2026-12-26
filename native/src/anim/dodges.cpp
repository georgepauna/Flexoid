#include "dodges.h"

#include "../core/math.h"
#include "combat.h"
#include "moves.h"
#include "story.h"
#include "weight.h"

namespace fx::anim {
namespace {

constexpr double DEG = PI / 180;
constexpr auto D = DODGED;
/** The ground, in leg lengths a second. */
constexpr double GROUND = D.speed / LEG;
/** Under 1 a leap hangs a little (`flight`). */
constexpr double HANG = 0.75;
/** How the feet stand in the guard (`guard`). */
constexpr FootPose STANCE_L{.x = 0.04, .z = 0.22, .pitch = 0, .yaw = 0}, STANCE_R{.x = -0.06, .z = -0.24, .pitch = 16, .yaw = 50};

/** How far beyond its place in the guard the leading foot comes down: the body is stopped over it. */
constexpr double BEYOND = 0.2;

/** A leap that way (degrees to the left of straight ahead), off the foot on the other side. */
ClipDef leapt(const char* label, double heading) {
  const double dx = sin(heading * DEG), dz = cos(heading * DEG);
  const Hand lead = dx > 0.1 ? L : R;
  // the hips turn out of the line of the target in the guard: what is a lean that way is so much to the side and so much ahead of them
  const double bx = sin((heading + 28) * DEG), bz = cos((heading + 28) * DEG);
  const double y0 = -0.04, y1 = -0.12, air = D.lands - D.leaps, up = (0.5 * GRAVITY * HANG * air) / LEG, drift = (y1 - y0) / air;
  const auto ground = track({{0, -0.1, 0}, {D.leaps, y0, up + drift}, {D.lands, y1, drift - up}, {0.575, -0.27, 0}, {0.68, -0.25, 0.4}, {0.95, -0.1, 0}});
  // where the hips are on the ground that is covered: left behind by the push, ahead as they come down, and over the foot that stops them
  const Curve hips = curve({{0, 0}, {0.08, -0.05}, {0.26, 0}, {0.45, 0.05}, {0.58, 0.14}, {0.84, -0.09}, {1.02, 0}, {D.ends, 0}});
  // the chest goes first and is held back as the feet come under it
  const Curve lean = curve({{0, 0}, {0.06, 15}, {0.2, 10}, {0.42, -9}, {0.57, -20}, {0.74, -8}, {0.95, 0}, {D.ends, 0}});
  const Curve squat = curve({{0, 0}, {0.4, 0.1}, {0.58, 1}, {0.72, 0.8}, {0.98, 0}, {D.ends, 0}});
  const Curve fists = curve({{0, 0}, {0.09, -1}, {0.26, -0.5}, {0.46, 0.4}, {0.61, 1}, {0.78, 0.2}, {1.0, 0}, {D.ends, 0}});
  const Curve reach = curve({{D.lifts, -GROUND * D.lifts}, {0.08, 0.1}, {0.2, 0.5}, {0.36, 0.78}, {D.lands, BEYOND + GROUND * (D.travels - D.lands)}});
  const auto high = track({{D.lifts, 0, 3.2}, {0.2, 0.25, 0.3}, {0.36, 0.17, -0.8}, {D.lands, 0, -2.4}});
  const Curve drawn = curve({{D.leaps, -GROUND * D.leaps}, {0.12, -0.78}, {0.22, -0.66}, {0.36, -0.28}, {D.travels, 0}});
  const auto drawnUp = track({{D.leaps, 0, 3.4}, {0.14, 0.2, 1.4}, {0.26, 0.28, 0}, {0.42, 0.17, -1.2}, {D.joins, 0, -1.6}});
  return {.label = label, .group = "Traverse", .duration = D.ends, .loop = false, .speed = D.speed, .heading = heading, .travels = D.travels, .fine = true,
    .fn = [=](Pose& p, double t) {
      guardArmed(p);
      const double h = hips(t), a = lean(t), c = squat(t), f = 0.08 * fists(t), open = pulse(t, 0.03, 0.18, 0.36, 0.6);
      p.hips(h * dx, t > D.leaps && t < D.lands ? flight(t, D.leaps, D.lands, y0, y1, HANG) : ground(t), h * dz, 6 + 0.4 * a * bz + 7 * c, -28, -0.4 * a * bx);
      p.spine(10 + 0.6 * a * bz + 9 * c, -10, -0.6 * a * bx);
      p.head(4 - 0.5 * a * bz - 9 * c, 34, 0.55 * a * bx);
      // the fists stay up; they are late for where the body goes, and go on when it stops
      p.reach(L, {.at = V3{GUARD_L[0] + f * dx + 0.09 * open, GUARD_L[1] + 0.03 * open - 0.05 * c, GUARD_L[2] + f * dz}, .space = "body", .elbow = V3{0.3, -1, 0}});
      p.reach(R, {.at = V3{GUARD_R[0] - f * dx + 0.15 * open, GUARD_R[1] - 0.09 * open - 0.05 * c, GUARD_R[2] + f * dz}, .space = "body", .elbow = V3{0.4, -1, 0}});
      for (const Hand side : {L, R}) {
        const FootPose& at = side == L ? STANCE_L : STANCE_R;
        double way, y, pitch;
        if (side == lead) {
          way = t < D.lifts ? -GROUND * t : t < D.lands ? reach(t) : t < D.travels ? BEYOND + GROUND * (D.travels - t) : BEYOND * (1 - smoothstep(D.home[0] + 1. / 60, D.home[1] - 1. / 60, t));
          y = t < D.lifts ? 0 : t < D.lands ? high(t) : hopOver((t - D.home[0]) / (D.home[1] - D.home[0]), 0.05);
          pitch = lerp(at.pitch, 4, pulse(t, 0, 0.1, D.home[0], D.home[1])) + 20 * pulse(t, 0.02, 0.12, 0.3, D.lands);
        } else {
          way = t < D.leaps ? -GROUND * t : t < D.travels ? drawn(t) : 0;
          y = t < D.leaps ? 0 : t < D.joins ? drawnUp(t) : 0;
          pitch = at.pitch + (56 - at.pitch) * pulse(t, 0, D.leaps, 0.2, 0.4);
        }
        p.foot(side, {.x = at.x + way * dx, .y = y, .z = at.z + way * dz, .pitch = pitch, .yaw = at.yaw});
      }
    }};
}

constexpr ArmPose REACHED{.raise = -60, .swing = 76, .twist = 0, .elbow = 26};
constexpr ArmPose HUGGED{.raise = -55, .swing = 62, .twist = 10, .elbow = 112};

/** Ahead, under a blow and past it: a dive off the front foot, over the hands and the shoulders in a ball, and out of it onto the feet with what is left of the way. */
ClipDef rolled() {
  constexpr double OVER = 0.28;
  const Curve pitch = curve({{0, 6}, {0.06, 26}, {0.16, 92}, {OVER, 186}, {0.38, 266}, {0.47, 330}, {0.56, 360}, {0.68, 377}, {0.94, 366}, {D.ends, 366}});
  // let fall from the first moment and no faster than things fall, caught by the arms and the round of the back
  const double G = (1.06 * GRAVITY) / LEG;
  const auto fall = [G](double t) { return -0.1 - 0.5 * G * t * t; };
  const auto low = track({{OVER, fall(OVER), -G * OVER}, {0.375, -0.69, 0}, {0.45, -0.64, 1.3}, {0.6, -0.37, 1.7}, {0.78, -0.15, 0.7}, {0.96, -0.1, 0}});
  return {.label = "Dodge with a roll", .group = "Traverse", .duration = D.ends, .loop = false, .speed = D.speed, .travels = D.travels, .fine = true,
    .fn = [=](Pose& p, double t) {
      guardArmed(p);
      const double th = pitch(t), tuck = smoothstep(0.17, 0.3, t) * (1 - smoothstep(0.42, 0.56, t)), up = 1 - smoothstep(0, 0.08, t) + smoothstep(0.52, 0.92, t);
      const Trunk hips = turned(t < OVER ? fall(t) : low(t), th, pulse(t, 0.03, 0.24, 0.44, 0.7));
      p.hips(0, hips.y, hips.z, th, -28 * up, 0);
      p.spine(lerp(46 * tuck + 14 * (1 - tuck), 10, up), -10 * up, 0);
      p.head(lerp(40 * smoothstep(0.12, 0.24, t) * (1 - smoothstep(0.42, 0.56, t)), 4, up), 34 * up, 0);
      const ArmPose arm = mixArm(mixArm(REACHED, HUGGED, tuck), rest({.shrug = 6}), up);  // (the arms of the guard)
      p.arm(L, arm).arm(R, armWith(arm, {.swing = arm.swing - 8 * tuck, .elbow = arm.elbow - 10 * tuck}));
      p.reach(L, {.at = GUARD_L, .space = "body", .elbow = V3{0.3, -1, 0}, .mix = up}).reach(R, {.at = GUARD_R, .space = "body", .elbow = V3{0.4, -1, 0}, .mix = up});
      p.fingers(both, lerp(0.5, 1, up));
      // past the top the feet are counted from the turn they are coming up to
      const bool over = t >= OVER;
      for (const Hand side : {L, R}) {
        const double off = side == L ? 3. / 60 : 1. / 60, on = side == L ? 28. / 60 : 31. / 60;
        FootPose leg = legFrom(side, hips, {.down = 0.55, .fwd = 0.25, .out = 0.07, .pitch = 10}), down = side == L ? STANCE_L : STANCE_R;
        if (over) down.z += GROUND * max(0, D.travels - max(t, on));
        else down.z -= GROUND * min(t, off), down.pitch = lerp(down.pitch, 60, clamp(t / off, 0, 1));
        leg.pitch -= over ? 360 : 0;
        FootPose foot = footMix(down, leg, over ? 1 - smoothstep(on - 0.13, on, t) : smoothstep(off, OVER - 0.02, t));
        // (off the ground at once and on it at once: at ten metres a second a foot that is let trail is dragged)
        foot.y += over ? 0.12 * smoothstep(on - 0.12, on - 0.05, t) * clamp((on - t) * 30, 0, 1) : 0.11 * clamp((t - off) * 30, 0, 1) * (1 - smoothstep(0.12, 0.24, t));
        p.foot(side, foot);
      }
    }};
}

List<ClipMark> leaping(Bone lead) { return {{D.leaps, "leap", Hips}, {D.lands, "land", Hips}, {D.home[1], "step", lead}}; }

}  // namespace

const Named<ClipDef>& DODGES() {
  static const Named<ClipDef> defs{
    {"DodgeBack", leapt("Dodge back", 180)},
    {"DodgeLeft", leapt("Dodge to the left", 90)},
    {"DodgeRight", leapt("Dodge to the right", -90)},
    {"DodgeBackLeft", leapt("Dodge back and to the left", 135)},
    {"DodgeBackRight", leapt("Dodge back and to the right", -135)},
    {"DodgeAheadLeft", leapt("Dodge ahead and to the left", 45)},
    {"DodgeAheadRight", leapt("Dodge ahead and to the right", -45)},
    {"DodgeRoll", rolled()},
  };
  return defs;
}

const Named<List<ClipMark>>& DODGE_MARKS() {
  static const Named<List<ClipMark>> all{
    {"DodgeBack", leaping(RightFoot)}, {"DodgeLeft", leaping(LeftFoot)}, {"DodgeRight", leaping(RightFoot)},
    {"DodgeBackLeft", leaping(LeftFoot)}, {"DodgeBackRight", leaping(RightFoot)}, {"DodgeAheadLeft", leaping(LeftFoot)}, {"DodgeAheadRight", leaping(RightFoot)},
    {"DodgeRoll", {{D.leaps, "leap", Hips}, {D.lands, "step", LeftFoot}, {31. / 60, "step", RightFoot}}},
  };
  return all;
}

}  // namespace fx::anim
