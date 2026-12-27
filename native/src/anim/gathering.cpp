#include "gathering.h"

#include "../core/math.h"
#include "chores.h"
#include "handle.h"
#include "moves.h"
#include "pose.h"
#include "social.h"
#include "spells.h"
#include "story.h"

namespace fx::anim {
namespace {

/** How long the way into a stroke is, and the way out of it. */
constexpr double INTO = 0.6, OUT = 0.6;
/** When a foot leaves and when it is down, and how high it is lifted between (leg lengths). */
struct Step { double from, to, high; };
constexpr Step L_IN{0.07, 0.27, 0.045}, R_IN{0.34, 0.54, 0.045}, R_OUT{0.07, 0.27, 0.045}, L_OUT{0.34, 0.54, 0.045};
/** Between standing and the stroke `name` as it begins: `k` how far the body is, `l` and `r` when each foot goes; `out` the other way round. */
void between(Pose& p, std::string_view name, double t, double k, const Step& l, const Step& r, bool out = false) {
  stand(p);
  const FootPose standL = p.footL, standR = p.footR;
  const Pose o = mixPose(p, [&](Pose& q) { SOCIAL().at(name).fn(q, 0, 0); }, k);
  for (const Hand side : {L, R}) {
    const Step& s = side == L ? l : r;
    const auto [a, y] = stepped(t, s.from, s.to, s.high);
    FootPose f = footMix(side == L ? standL : standR, side == L ? o.footL : o.footR, out ? 1 - a : a);
    f.y += y;
    p.foot(side, f);
  }
  // (the weight is on the other foot while one goes)
  const auto over = [&](const Step& s) { return pulse(t, s.from - 0.13, s.from + 0.08, s.to - 0.08, s.to + 0.13); };
  const double onL = over(r), onR = over(l);
  p.hipsOffset.x += 0.12 * onL - 0.08 * onR;
  p.hipsOffset.z += 0.02 * onL;
}

// ---- a hide -----------------------------------------------------------------------------------------------------------------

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

/** The knees put down in turn: how long that is; and up again over the right one, set out ahead. */
constexpr double DOWN = 1.15, UP = 1.55;

ClipDef work(const char* label, double duration, bool loop, bool holds, Fn<void(Pose&, double)> fn) {
  return {.label = label, .group = "Work", .duration = duration, .loop = loop, .holds = holds, .fn = [fn = std::move(fn)](Pose& p, double t, double) { fn(p, t); }};
}
double kneels(double t, double time) { return smoothstep(0.02, time, t); }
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
  static const Curve swung = curve({{0, 0}, {0.12, -0.05}, {0.48, 0.94}, {INTO, 1}}), rests = curve({{0, 1}, {0.1, 0.94}, {0.44, 0.05}, {0.52, -0.01}, {OUT, 0}});
  static const Named<ClipDef> defs{
    {"ChopReady", work("Chop: the axe lifted to it", INTO, false, true, [](Pose& p, double t) { between(p, "Chop", t, swung(t), L_IN, R_IN); })},
    {"ChopEnd", work("Chop: the axe let down", OUT, false, false, [](Pose& p, double t) { between(p, "Chop", t, rests(t), L_OUT, R_OUT, true); })},
    {"MineReady", work("Mine: the pick lifted to it", INTO, false, true, [](Pose& p, double t) { between(p, "Mine", t, swung(t), L_IN, R_IN); })},
    {"MineEnd", work("Mine: the pick let down", OUT, false, false, [](Pose& p, double t) { between(p, "Mine", t, rests(t), L_OUT, R_OUT, true); })},
    {"GatherReady", work("Gather: down on a knee", 0.6, false, true, [](Pose& p, double t) { between(p, "Gather", t, kneels(t, 0.6), {0.03, 0.29, 0.05}, {0.29, 0.53, 0.05}); })},
    {"GatherEnd", work("Gather: up again", 0.6, false, false, [](Pose& p, double t) { between(p, "Gather", t, 1 - kneels(t, 0.58), {0.31, 0.57, 0.05}, {0.05, 0.31, 0.05}, true); })},
    {"SkinReady", work("Skin an animal: down beside it", DOWN, false, true, goesDown)},
    {"Skin", work("Skin an animal", ROUND, true, false, [](Pose& p, double t) { skins(p, 1, 1, 1, t), knelt(p, 1, 1); })},
    {"SkinEnd", work("Skin an animal: up again", UP, false, false, getsUp)},
  };
  return defs;
}
const Named<List<ClipMark>>& GATHERING_MARKS() {
  static const Named<List<ClipMark>> all{
    {"ChopReady", {{L_IN.to, "step", LeftFoot}, {0.42, "reach", LeftHand}, {R_IN.to, "step", RightFoot}}},
    {"ChopEnd", {{0.12, "release", LeftHand}, {R_OUT.to, "step", RightFoot}, {L_OUT.to, "step", LeftFoot}}},
    {"MineReady", {{L_IN.to, "step", LeftFoot}, {0.42, "reach", LeftHand}, {R_IN.to, "step", RightFoot}}},
    {"MineEnd", {{0.12, "release", LeftHand}, {R_OUT.to, "step", RightFoot}, {L_OUT.to, "step", LeftFoot}}},
    {"GatherReady", {{0.29, "step", LeftFoot}, {0.53, "step", RightFoot}}},
    {"GatherEnd", {{0.31, "step", RightFoot}, {0.57, "step", LeftFoot}}},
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
