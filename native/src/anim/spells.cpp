#include "spells.h"

#include "../core/math.h"
#include "living.h"
#include "parts.h"
#include "story.h"

namespace fx::anim {
namespace {

constexpr double HELD = 2;
/** A place of the world's, in metres whoever plays it, for a reach of that side (x to the figure's left). */
V3 spot(const Pose& p, Hand side, const V3& v) { return {((side == L ? 1 : -1) * v[0]) / p.size, v[1] / p.size, v[2] / p.size}; }

// ---- a charge --------------------------------------------------------------------------------------------------------------------

/** What is gathered between the palms at each step: how far apart they are, how high and how far ahead; the elbows; the back, the head and the knees. */
struct Step { V3 hands, elbow; double roll, wrist, back, head, down, open; };
const Step STEPS[] = {
  {{0.145, -0.2, 0.28}, {0.7, -0.8, -0.5}, 24, 0, 12, 10, 0.02, 0.42},
  {{0.29, 0.06, 0.32}, {1, 0.15, -0.35}, 0, 0, 1, 2, 0.05, 0.26},
  {{0.19, 0.6, 0.1}, {1, 0, 0.1}, -30, 0, -13, -14, 0.075, 0.1},
};
/** Gathered as far as `step`, 0 to 2, `u` into the loop: it beats twice a loop, and the more there is of it the more it shakes. */
void charged(Pose& p, int step, double u) {
  static constexpr double SHAKES[] = {0, 0.25, 1};
  const Step& s = STEPS[step];
  const double a = u * TAU, beat = sin(a * 2), slow = sin(a), shake = SHAKES[step] * sin(a * 14);
  stand(p);
  p.hips(0, -0.036 - s.down - 0.004 * beat, 0, 2, 0.6 * slow, 0);
  p.foot(L, {.x = 0.07, .z = 0.1, .yaw = 12}).foot(R, {.x = -0.08, .z = -0.1, .pitch = 5, .yaw = 24});
  p.spine(s.back - 1.2 * beat, 2 * slow, 0.8 * slow + 0.5 * shake);
  p.head(s.head, -2 * slow, 0);
  for (const Hand side : {L, R}) {
    const auto [x, y, z] = s.hands;
    p.arm(side, rest({.shrug = 3 + 4 * step + breath(u, 2), .wrist = V3{s.wrist, 0, 0}}));
    // (the ball between them swells on the beat)
    p.reach(side, {.at = {x + (0.012 + 0.008 * step) * beat + 0.004 * shake, y + (side == L ? 0.015 : -0.015) * slow + 0.005 * shake, z}, .space = "body", .elbow = s.elbow, .roll = s.roll});
  }
  p.fingers(both, s.open + 0.05 * beat);
}
constexpr double THROWN = 0.2;
/** From over the head down before the breast with all of the back behind it. */
void chargeLet(Pose& p, double t) {
  static const Curve OUT = curve({{0, 0}, {0.04, -0.02}, {THROWN, 1.04}, {0.3, 1}, {0.5, 0.96}, {1, 0}}), BACK = curve({{0, -1}, {0.05, -1.05}, {THROWN, 0.5}, {0.32, 1}, {0.52, 0.8}, {1, 0}});
  const double g = clamp(1 - smoothstep(0.02, THROWN, t), 0, 1), out = OUT(t), k = clamp(out, 0, 1), b = BACK(t), on = t < THROWN ? 1 : k;
  const Step& s = STEPS[2];
  stand(p);
  p.hips(0, -0.036 - 0.075 * g - 0.06 * k, 0.03 * max(b, 0.0), 2 + 3 * max(b, 0.0), 0, 0);
  p.foot(L, {.x = 0.07, .z = 0.1, .yaw = 12}).foot(R, {.x = -0.08, .z = -0.1, .pitch = 5, .yaw = 24});
  p.spine(b < 0 ? 13 * b : 15 * b, 0, 0);
  p.head(b < 0 ? 14 * b : -9 * b, 0, 0);
  for (const Hand side : {L, R}) {
    p.arm(side, rest({.shrug = 10 * on, .wrist = V3{-56 * k, 0, 0}}));
    p.reach(side, {.at = mix3(s.hands, {0.13, 0.13, 0.55}, out), .space = "body", .elbow = mix3(s.elbow, {1, -0.8, 0}, k), .roll = lerp(s.roll, -60, k), .mix = on});
  }
  p.fingers(both, lerp(0.45, lerp(s.open, 0.02, k), on));
}

// ---- set down on the ground ---------------------------------------------------------------------------------------------------

/** One arm up like a flag, the other low and ahead with its palm to the ground, `g`; and the high one brought over and down to point at the spot, `th`. */
void grounded(Pose& p, double g, double th) {
  const double up = clamp(g, 0, 1), out = clamp(th, 0, 1), on = max(up, out);
  stand(p);
  p.hips(0, -0.03 - 0.055 * up - 0.1 * out, 0.01 * up + 0.12 * th, -3 * up + 10 * th, -16 * up + 14 * out, 0);
  p.spine(-5 * g + 13 * th, -14 * up + 18 * out, 4 * up);
  p.head(4 * up - 3 * th, 28 * up - 30 * out, -3 * up);
  p.arm(R, rest({.shrug = 12 * up + 4 * out, .wrist = V3{-28 * up * (1 - out) + 8 * out, 0, 0}})).arm(L, rest({.shrug = 2 * up, .wrist = V3{-30 * up, 0, 0}}));
  p.reach(R, {.at = {0.27, 0.64, 0.04}, .space = "body", .elbow = {1, -0.2, -0.2}, .roll = -70, .mix = up});
  p.reachOver(R, {.at = {0.1, 0.06, 0.64}, .space = "body", .elbow = {1, -0.5, 0}, .roll = -84, .mix = out});
  p.reach(L, {.at = mix3({0.13, -0.13, 0.54}, {0.3, -0.3, -0.06}, out), .space = "body", .elbow = mix3({1, -0.4, 0}, {0.8, 0, -1}, out), .roll = -80, .mix = on});
  p.fingers(R, lerp(0.45, lerp(0.06, 0, out), on)).fingers(L, lerp(0.45, lerp(0.05, 0.6, out), on));
}

// ---- a ward ------------------------------------------------------------------------------------------------------------------------

/** Both palms thrown up before the face, one over the other, the weight gone back from them and the head low behind: `k` of the way; `push` is what it takes, in waves. */
void warded(Pose& p, double k, double push = 0) {
  const double up = clamp(k, 0, 1);
  stand(p);
  p.hips(0, -0.03 - 0.07 * up, -0.045 * k - 0.006 * push, 2 - 4 * up, -14 * up, 0);
  p.foot(L, {.x = 0.075, .z = 0.1, .yaw = 10}).foot(R, {.x = -0.08, .z = -0.12, .yaw = 34});
  p.spine(-3 * up - 2 * push, -12 * up, 0);
  p.head(9 * up + 1.5 * push, 24 * up, 0);
  for (const Hand side : {L, R}) {
    p.arm(side, rest({.shrug = 9 * up, .wrist = V3{-62 * up, 0, 0}}));
    p.reach(side, {.at = side == L ? V3{0.06, 0.31 - 0.004 * push, 0.47 - 0.02 * push} : V3{0.17, 0.09, 0.41 - 0.016 * push}, .space = "body", .elbow = {1, -0.7, 0.1}, .roll = -56, .mix = up});
  }
  p.fingers(both, lerp(0.45, 0.03, up));
}
constexpr double WARD = 0.18;

// ---- hands laid on ----------------------------------------------------------------------------------------------------------------

/** Where the one lies who is mended (on the back, `Fallen`), from the one who mends: metres at 1.75 m to the left and ahead, and turned so far to the left; the breast is straight ahead then. */
const ClipOther MENDED{"Fallen", 0.559, 0.262, 130};
/** Standing before one who stands: as far, face to face. */
constexpr double FACED = 0.66;
/** Down on both knees over somebody: `kneel` how far down, `lean` how far over them, `on` the hands on the breast, `w` a slow wave, `press` how far they sink with it. */
void mends(Pose& p, double kneel, double lean, double on, double w = 0, double press = 0) {
  p.hips(0, lerp(-0.03, -0.5, kneel), 0.02 * kneel - 0.02 * lean, 2 + 10 * kneel + 25 * lean + 0.8 * w, 0, 0);
  p.spine(12 * kneel + 22 * lean + 1.2 * w, 1.5 * w, 0);
  p.head(14 * kneel - 9 * lean, 0, 3 * w * on);
  p.arm(L, rest({.swing = -5 + 42 * kneel})).arm(R, rest({.swing = -5 + 46 * kneel}));
  for (const Hand side : {L, R}) {
    const bool left = side == L;
    p.reach(side, {.at = spot(p, side, {left ? 0.08 : -0.1, (left ? 0.285 : 0.29) - 0.014 * press, left ? 0.62 : 0.68}), .space = "world", .elbow = {0.9, -0.6, -0.1}, .roll = left ? -58.0 : -62.0, .mix = on});
  }
  p.fingers(both, lerp(0.45, 0.1, on));
}
/** The knees put down one after the other, and taken up again: `r` and `l` how far back each foot has gone, `on` the right one set out ahead to rise over. */
void knelt(Pose& p, double r, double l, double ry = 0, double ly = 0, double on = 0) {
  p.foot(R, {.x = -0.07, .y = 0.06 * ry, .z = -0.02 - 0.63 * r + 0.26 * on, .pitch = 75 * r, .yaw = lerp(14, -3, r)});
  p.foot(L, {.x = 0.07, .y = 0.06 * ly, .z = 0.02 - 0.67 * l, .pitch = 75 * l, .yaw = lerp(18, -3, l)});
}
/** Before one who stands: a palm to the breast and the other under it, turned up; the head bowed over them. */
void lays(Pose& p, double on, double w = 0, double press = 0) {
  stand(p);
  p.hips(0, -0.034 - 0.012 * on, 0.02 * on, 2 + 3 * on, 0.8 * w, 0);
  p.spine(3 + 7 * on + 0.8 * w, 2 * w, 0);
  p.head(13 * on, -2 * w, 4 * w * on);
  p.arm(R, rest({.shrug = 4 * on, .wrist = V3{-46 * on, 0, 0}})).arm(L, rest({.shrug = 2 * on, .wrist = V3{-20 * on, 0, 0}}));
  p.reach(R, {.at = spot(p, R, {-0.05, 1.23, FACED - 0.19 + 0.012 * press}), .space = "world", .elbow = {1, -0.7, 0}, .roll = -60, .mix = on});
  p.reach(L, {.at = spot(p, L, {0.06, 1.06, FACED - 0.24 + 0.012 * press}), .space = "world", .elbow = {0.8, -1, 0}, .roll = 92, .mix = on});
  p.fingers(both, lerp(0.45, 0.12, on));
}
struct Waves { double w, b; };
Waves waves(double t) { return {sin((TAU * t) / HELD), 0.5 - 0.5 * cos((TAU * 2 * t) / HELD)}; }

BlowInfo thrown(double free) { return {.free = free, .reach = 0, .arc = 0, .by = "thrown"}; }
ClipDef charge(const Str& label, int step) {
  return {.label = label, .group = "Ranged", .duration = HELD, .loop = true, .squares = true, .fn = [step](Pose& p, double, double u) { charged(p, step, u); }, .body = 0};
}

}  // namespace

const Named<ClipDef>& SPELLS() {
  static const Named<ClipDef> defs = [] {
    const Curve rises = curve({{0, 0}, {0.42, 1.04}, {0.5, 1}}), falls = curve({{0, 1}, {0.05, 1.03}, {0.25, 0}, {1.25, 0}}), points = curve({{0, 0}, {0.05, -0.03}, {0.25, 1.03}, {0.38, 1}, {0.7, 0.97}, {1.25, 0}});
    const Curve throwsUp = curve({{0, 0}, {0.13, 0.9}, {WARD, 1.03}, {0.3, 1}});
    const List<ClipOther> lies{MENDED}, stands{{"Idle", 0, FACED, 180}};
    return Named<ClipDef>{
      {"ChargeLow", charge("Charge a spell: begun", 0)},
      {"ChargeMid", charge("Charge a spell: half", 1)},
      {"ChargeFull", charge("Charge a spell: full", 2)},
      {"ChargeRelease", {.label = "Charge a spell: let go", .group = "Ranged", .duration = 1, .loop = false, .blow = thrown(0.8), .squares = true, .fn = [](Pose& p, double t) { chargeLet(p, t); }, .body = 0}},
      {"CastGroundReady", {.label = "Cast on the ground: a hand up", .group = "Ranged", .duration = 0.5, .loop = false, .holds = true, .fn = [=](Pose& p, double t) {
        const auto [k, y] = stepped(t, 0.12, 0.34, 0.05);
        grounded(p, rises(t), 0), stance(p, k, y, 0.24);
        p.hipsOffset.x -= 0.12 * pulse(t, 0, 0.12, 0.26, 0.44);
      }, .body = 0}},
      {"CastGroundHold", {.label = "Cast on the ground: held", .group = "Ranged", .duration = HELD, .loop = true, .fn = [](Pose& p, double t) { grounded(p, 1, 0), stance(p, 1, 0, 0.24), tense(p, t); }, .body = 0}},
      {"CastGroundRelease", {.label = "Cast on the ground: set down", .group = "Ranged", .duration = 1.25, .loop = false, .blow = thrown(1.02), .fn = [=](Pose& p, double t) {
        const auto [k, y] = stepped(t, 0.78, 1.02, 0.04);
        grounded(p, falls(t), points(t)), stance(p, 1 - k, y, 0.24);
        p.hipsOffset.x -= 0.16 * pulse(t, 0.52, 0.76, 0.92, 1.14), p.hipsOffset.z -= 0.12 * pulse(t, 0.5, 0.76, 0.88, 1.1);
      }, .body = 0}},
      {"WardReady", {.label = "Ward: thrown up", .group = "Ranged", .duration = 0.3, .loop = false, .holds = true, .squares = true, .fn = [=](Pose& p, double t) { warded(p, throwsUp(t)); }, .body = 0}},
      {"WardHold", {.label = "Ward: held", .group = "Ranged", .duration = HELD, .loop = true, .squares = true, .fn = [](Pose& p, double t) { const auto [w, b] = waves(t); warded(p, 1, b), tense(p, t, 0.4), p.hipsOffset.x += 0.006 * w; }, .body = 0}},
      {"WardEnd", {.label = "Ward: let down", .group = "Ranged", .duration = 0.6, .loop = false, .squares = true, .fn = [](Pose& p, double t) { warded(p, 1 - smoothstep(0, 0.52, t)); }, .body = 0}},
      {"MendReady", {.label = "Mend one who lies there: down beside them", .group = "Act", .duration = 1.3, .loop = false, .holds = true, .with = lies, .sized = true, .fn = [](Pose& p, double t) {
        const double r = smoothstep(0.06, 0.38, t), l = smoothstep(0.34, 0.64, t);
        mends(p, smoothstep(0.08, 0.74, t), smoothstep(0.44, 1.14, t), smoothstep(0.55, 1.2, t));
        p.hipsOffset.x += 0.05 * pulse(t, 0.04, 0.2, 0.3, 0.5);
        knelt(p, r, l, pulse(t, 0.06, 0.18, 0.26, 0.38), pulse(t, 0.34, 0.46, 0.52, 0.64));
      }, .body = 0}},
      {"MendHold", {.label = "Mend one who lies there", .group = "Act", .duration = HELD, .loop = true, .with = lies, .sized = true, .fn = [](Pose& p, double t) { const auto [w, b] = waves(t); mends(p, 1, 1, 1, w, b), knelt(p, 1, 1); }, .body = 0}},
      {"MendEnd", {.label = "Mend one who lies there: up again", .group = "Act", .duration = 1.7, .loop = false, .with = lies, .sized = true, .fn = [](Pose& p, double t) {
        // a foot set and up over it, the hands from them first
        const double r = 1 - smoothstep(0.4, 0.72, t), l = 1 - smoothstep(0.98, 1.28, t), on = smoothstep(0.4, 0.72, t) * (1 - smoothstep(1.36, 1.56, t));
        mends(p, 1 - smoothstep(0.66, 1.3, t), 1 - smoothstep(0.1, 0.72, t), 1 - smoothstep(0, 0.42, t));
        p.hipsOffset.x += 0.06 * pulse(t, 0.24, 0.42, 0.62, 0.86) - 0.05 * pulse(t, 0.84, 1.0, 1.16, 1.4);
        p.hipsOffset.z += 0.11 * pulse(t, 0.6, 0.94, 1.1, 1.5);
        knelt(p, r, l, 2 * pulse(t, 0.4, 0.52, 0.6, 0.72) + 0.5 * pulse(t, 1.36, 1.44, 1.48, 1.56), pulse(t, 0.98, 1.1, 1.16, 1.28), on);
      }, .body = 0}},
      {"MendStandReady", {.label = "Mend one who stands: hands laid on", .group = "Act", .duration = 0.7, .loop = false, .holds = true, .with = stands, .sized = true, .fn = [](Pose& p, double t) { lays(p, smoothstep(0.02, 0.62, t)); }, .body = 0}},
      {"MendStandHold", {.label = "Mend one who stands", .group = "Act", .duration = HELD, .loop = true, .with = stands, .sized = true, .fn = [](Pose& p, double t) { const auto [w, b] = waves(t); lays(p, 1, w, b); }, .body = 0}},
      {"MendStandEnd", {.label = "Mend one who stands: hands taken back", .group = "Act", .duration = 0.8, .loop = false, .with = stands, .sized = true, .fn = [](Pose& p, double t) { lays(p, 1 - smoothstep(0.04, 0.72, t)); }, .body = 0}},
    };
  }();
  return defs;
}
const Named<List<ClipMark>>& SPELLS_MARKS() {
  const auto l = [](double t) { return ClipMark{t, "step", LeftFoot}; };
  const auto r = [](double t) { return ClipMark{t, "step", RightFoot}; };
  const auto hands = [](double t, const char* kind) { return List<ClipMark>{{t, kind, LeftHand}, {t, kind, RightHand}}; };
  static const Named<List<ClipMark>> all{
    {"ChargeRelease", hands(THROWN, "launch")},
    {"CastGroundReady", {l(0.34)}},
    {"CastGroundRelease", {{0.25, "launch", RightHand}, l(1.02)}},
    {"MendReady", {r(0.38), l(0.64), {1.14, "reach", LeftHand}, {1.14, "reach", RightHand}}},
    {"MendEnd", {{0.08, "release", LeftHand}, {0.08, "release", RightHand}, r(0.72), l(1.28), r(1.56)}},
    {"MendStandReady", hands(0.58, "reach")},
    {"MendStandEnd", hands(0.1, "release")},
  };
  return all;
}

}  // namespace fx::anim
