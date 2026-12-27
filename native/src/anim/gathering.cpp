#include "gathering.h"

#include "../core/math.h"
#include "chores.h"
#include "pose.h"
#include "story.h"

namespace fx::anim {
namespace {

/** Three cuts to a round, each as the hide is drawn off a little further; then a new hold of it. */
constexpr double ROUND = 3.2, CUTS[] = {0.62, 1.32, 2.02};
constexpr struct { double lets = 2.3, has = 2.86; } S;
/** The knife's way: laid in ahead and to the left, drawn along under the hide to the right, and back above it. */
double stroke(double t) {
  double s = 0;
  for (const double c : CUTS) s += pulse(t, c - 0.2, c + 0.06, c + 0.16, c + 0.48);
  return s;
}
double into(double t) {
  double s = 0;
  for (const double c : CUTS) s += pulse(t, c - 0.3, c - 0.14, c + 0.1, c + 0.24);
  return s;
}
/** How far the hide is drawn off: with every cut, and let down to be taken hold of lower. */
double drawn(double t) {
  static const Curve way = curve({{0, 0}, {0.5, 0.06}, {0.86, 0.36}, {1.2, 0.4}, {1.56, 0.68}, {1.9, 0.72}, {2.24, 1}, {S.lets, 1}, {2.62, 0.35}, {S.has, 0}, {ROUND, 0}});
  return way(t);
}
/** Over it on both knees: `kneel` how far down, `lean` how far over it, `on` the hands at it, `t` in the round. */
void skins(Pose& p, double kneel, double lean, double on, double t) {
  const double K = p.size, c = stroke(t), i = into(t), d = drawn(t), open = pulse(t, S.lets - 0.06, S.lets + 0.08, S.has - 0.12, S.has), slow = sin((TAU * t) / ROUND);
  p.hips(-0.012 * d * on, lerp(-0.03, -0.5, kneel) + 0.006 * d * on, 0.02 * kneel - 0.015 * lean - 0.012 * d * on, 2 + 8 * kneel + 17 * lean - 2 * d * on, 3 * d * on, 0);
  p.spine(10 * kneel + 17 * lean + (3 * i - 4 * d + slow) * on, (7 * d - 6 * c) * on, -2 * d * on);
  p.head(14 * kneel - 3 * lean + 2 * d * on, (4 * c - 5 * d) * on, 4 * on);
  p.arm(L, rest({.swing = -5 + 40 * kneel, .shrug = 5 * d * on})).arm(R, rest({.swing = -5 + 40 * kneel}));
  // the left hand has the edge of the hide and draws it up and towards the breast, off what the knife frees
  const V3 hold = mix3({HIDE[0] + 0.13, HIDE[1] + 0.05, HIDE[2] + 0.02}, {HIDE[0] + 0.2, HIDE[1] + 0.27, HIDE[2] - 0.17}, d);
  p.reach(L, {.at = at(L, {hold[0], hold[1] + 0.05 * open, hold[2]}, K), .space = "world", .point = "grip", .elbow = {1, -0.2, -0.3}, .roll = -60, .mix = on});
  const double y = HIDE[1] + 0.055 - 0.05 * i + 0.035 * d;
  p.reach(R, {.at = at(R, mix3({HIDE[0] - 0.02, y, HIDE[2] - 0.02}, {HIDE[0] - 0.17, y - 0.015, HIDE[2] - 0.12}, c), K), .space = "world", .point = "grip", .elbow = {1, -0.4, -0.4}, .roll = -30, .mix = on});
  p.grip(R, {.up = unit(mix3({0.55, -0.2, 0.8}, {0.8, -0.16, 0.56}, c)), .fwd = unit({0.35, -0.86, -0.36}), .mix = on});
  p.fingers(R, lerp(0.8, 1, on)).fingers(L, lerp(0.45, lerp(0.95, 0.35, open), on));
}

/** The feet under one who kneels: `r` and `l` how far each knee is down, `ry` and `ly` a foot lifted on its way, `on` the right one set out ahead to get up over. */
void knelt(Pose& p, double r, double l, double ry = 0, double ly = 0, double on = 0) {
  p.foot(R, {.x = -0.07, .y = 0.06 * ry, .z = -0.02 - 0.63 * r + 0.26 * on, .pitch = 75 * r, .yaw = lerp(14, -3, r)});
  p.foot(L, {.x = 0.07, .y = 0.06 * ly, .z = 0.02 - 0.67 * l, .pitch = 75 * l, .yaw = lerp(18, -3, l)});
}

/** The knees put down in turn: how long that is; and up again over the right one, set out ahead. */
constexpr double DOWN = 1.15, UP = 1.55;

ClipDef work(const char* label, double duration, bool loop, bool holds, Fn<void(Pose&, double)> fn) {
  return {.label = label, .group = "Work", .duration = duration, .loop = loop, .holds = holds, .fn = [fn = std::move(fn)](Pose& p, double t, double) { fn(p, t); }};
}
void goesDown(Pose& p, double t) {
  const double r = smoothstep(0.06, 0.36, t), l = smoothstep(0.32, 0.6, t);
  skins(p, smoothstep(0.06, 0.7, t), smoothstep(0.4, 1.08, t), smoothstep(0.5, 1.1, t), 0);
  p.hipsOffset.x += 0.05 * pulse(t, 0.04, 0.2, 0.28, 0.46);
  knelt(p, r, l, pulse(t, 0.06, 0.18, 0.24, 0.36), pulse(t, 0.32, 0.44, 0.48, 0.6));
}
void getsUp(Pose& p, double t) {
  const double r = 1 - smoothstep(0.3, 0.6, t), l = 1 - smoothstep(0.86, 1.16, t), on = smoothstep(0.3, 0.6, t) * (1 - smoothstep(1.22, 1.42, t));
  skins(p, 1 - smoothstep(0.54, 1.18, t), 1 - smoothstep(0.06, 0.6, t), 1 - smoothstep(0, 0.4, t), 0);
  p.hipsOffset.x += 0.06 * pulse(t, 0.14, 0.32, 0.5, 0.74) - 0.05 * pulse(t, 0.72, 0.88, 1.04, 1.28);
  p.hipsOffset.z += 0.11 * pulse(t, 0.48, 0.82, 0.98, 1.36);
  knelt(p, r, l, 2 * pulse(t, 0.3, 0.42, 0.48, 0.6) + 0.5 * pulse(t, 1.22, 1.3, 1.34, 1.42), pulse(t, 0.86, 0.98, 1.04, 1.16), on);
}

}  // namespace

const Named<ClipDef>& GATHERING() {
  static const Named<ClipDef> defs{
    {"SkinReady", work("Skin an animal: down beside it", DOWN, false, true, goesDown)},
    {"Skin", work("Skin an animal", ROUND, true, false, [](Pose& p, double t) { skins(p, 1, 1, 1, t), knelt(p, 1, 1); })},
    {"SkinEnd", work("Skin an animal: up again", UP, false, false, getsUp)},
  };
  return defs;
}
const Named<List<ClipMark>>& GATHERING_MARKS() {
  static const Named<List<ClipMark>> all{
    {"SkinReady", {{0.36, "step", RightFoot}, {0.6, "step", LeftFoot}, {1.06, "reach", LeftHand}}},
    {"Skin", {{CUTS[0], "strike", RightHand}, {CUTS[1], "strike", RightHand}, {CUTS[2], "strike", RightHand}, {S.lets, "release", LeftHand}, {S.has, "reach", LeftHand}}},
    {"SkinEnd", {{0.06, "release", LeftHand}, {0.6, "step", RightFoot}, {1.16, "step", LeftFoot}, {1.42, "step", RightFoot}}},
  };
  return all;
}
const Named<List<ClipPlace>>& GATHERING_PLACES() {
  static const List<ClipPlace> hide{{.thing = "an animal that lies there: where its hide comes off, the middle of the cuts", .at = HIDE}};
  static const Named<List<ClipPlace>> all{{"SkinReady", hide}, {"Skin", hide}, {"SkinEnd", hide}};
  return all;
}

}  // namespace fx::anim
