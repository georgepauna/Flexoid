#include "starved.h"

#include "../core/math.h"
#include "fallen.h"
#include "going.h"
#include "handle.h"
#include "living.h"
#include "manner.h"
#include "parts.h"
#include "story.h"
#include "weight.h"

namespace fx::anim {
namespace {

/** Bent over their own hunger, on bent legs, the chin out ahead; `b` the breath, `low` 0..1 sunk further to spring. The feet stand in it. */
void hungry(Pose& p, double b = 0, double low = 0) {
  p.hips(0, -0.1 - 0.13 * low - 0.004 * b, -0.055 - 0.05 * low, 17 + 6 * low, 0, 0);
  p.spine(27 + 5 * low - 2.2 * b, 0, 0);
  p.head(-33 - 9 * low + 1.2 * b, 0, 0);
  for (const Hand side : {L, R}) p.arm(side, {.raise = -58, .swing = 30, .twist = 6, .elbow = 86, .shrug = 9 + 1.6 * b, .wrist = {16, 0, 0}});
  p.fingers(both, 0.42);
  p.foot(L, {.x = 0.095, .z = 0.1, .yaw = 14}).foot(R, {.x = -0.105, .z = -0.12, .yaw = 24});
}
/** Where the two hands are before the chest (`body`), as `hungry` stands. */
constexpr V3 paws(Hand side) { return side == L ? V3{0.135, -0.14, 0.33} : V3{0.145, -0.07, 0.28}; }
void paw(Pose& p, Hand side, double x = 0, double y = 0, double z = 0) {
  const V3 at = paws(side);
  p.reach(side, {.at = {at[0] + x, at[1] + y, at[2] + z}, .space = "body", .elbow = {0.7, -1, -0.2}, .roll = -55});
}
/** The hand at the lips, the fingers to them. */
void lips(Pose& p, Hand side, double mix) { p.reachOver(side, {.at = {0.055, -0.085, 0.1}, .space = "mouth", .elbow = {0.8, -1, 0.1}, .roll = 62, .mix = mix}); }

// ---- going -----------------------------------------------------------------------

const Going& walkOf() {
  static const Going g = fitted(but(goingAt(Way::walk, 1.45), [](Going& r) {
    r.time = 0.84, r.down = 0.6, r.ahead = 0.44, r.ride = -0.105, r.sink = 0.022, r.lean = {19, 20}, r.heel = {-7, 0.52, 48, 4};
    r.thigh = {0, 0, 0, 0, 24, 46, 40}, r.knee = {0, 0, 0, 0, 76, 52, 26}, r.turn = {9, 15}, r.list = 4.5, r.sway = 0.036;
  }));
  return g;
}
const Going& runOf() {
  // thrown ahead of their own feet, the hands out for what they run at
  static const Going g = but(goingAt(Way::run, 5.6), [](Going& r) {
    r.lean = {r.lean[0] + 12, r.lean[1] + 21}, r.arm = {64, -14}, r.elbow = {38, 88}, r.off = r.off + 10, r.inward = 4;
    r.turn = {r.turn[0] + 2, r.turn[1] + 6}, r.list = r.list + 2, r.sway = 0.018, r.curl = 0.3;
  });
  return g;
}
/** The strides of one round of each. */
constexpr int PACES = 4;

// ---- eating ----------------------------------------------------------------------

constexpr struct { double x = 0.1, z = -0.65, pitch = 75, yaw = -4; } KNELT;
/** The hips of one who eats off the ground, low enough for the hands to get there; and what the hands take is there. */
constexpr struct { double y = -0.6, z = -0.21, pitch = 47; } OVER;
constexpr V3 food(Hand side, double x = 0, double z = 0) { return {0.165 + x, 0.045, (side == R ? 0.44 : 0.49) + z}; }
void knelt(Pose& p, Hand side) { p.foot(side, {.x = side == L ? KNELT.x : -KNELT.x, .z = KNELT.z, .pitch = KNELT.pitch, .yaw = KNELT.yaw}); }
/** Seconds of the loop, and the handfuls in it (the hands take turns). */
constexpr double FED = 5.2, HANDFULS = 5;
/** How far a hand is on its way from the ground (0) to the mouth (1), `f` handfuls in: quick up, a moment there with the teeth in it, down again. */
double lifted(double f) { const double k = f - floor(f); return smoothstep(0.1, 0.4, k) * (1 - smoothstep(0.62, 0.92, k)); }
/** Down on both knees over what lies before them, without the hands: `f` how many handfuls the right hand has had (the left is half of one behind), `up` 0..1 the head raised from it, `b` the breath. */
void bent(Pose& p, double f, double up = 0, double b = 0) {
  const double r = lifted(f), l = lifted(f + 0.5), bob = r + l;
  p.hips(0.012 * (r - l), OVER.y + 0.02 * up, OVER.z + 0.03 * up, OVER.pitch - 12 * up, 0, 1.6 * (l - r));
  p.spine(52 - 21 * up - 2 * b - 2.5 * bob, 5 * (l - r), 0);
  // (the mouth comes to meet the hand)
  p.head(-24 - 17 * up + 9 * bob * (1 - up), 5 * (r - l), 0);
  for (const Hand side : {L, R}) knelt(p, side);
}
/** And with them: from the ground to the mouth in turns. */
void eating(Pose& p, double f, double up = 0, double b = 0) {
  bent(p, f, up, b);
  for (const Hand side : {L, R}) {
    const double k = lifted(side == R ? f : f + 0.5), tear = sin(TAU * 2 * f) * (1 - k);
    p.arm(side, armWith(REST, {.shrug = 9, .wrist = V3{lerp(-34, 22, k), 0, 0}}));
    p.reach(side, {.at = food(side, 0.018 * tear, 0.02 * tear), .space = "world", .elbow = {1, -0.2, -0.5}, .roll = -62});
    lips(p, side, k);
    p.fingers(side, lerp(0.5, 0.75, k));
  }
}

/** Sat back on the heels with the hands in the lap: `b` the breath, `bow` 0..1 how far the head hangs. */
void back(Pose& p, double b = 0, double bow = 0) {
  p.hips(0, -0.705 - 0.003 * b, -0.4, 2, 0, 0);
  p.spine(9 + 9 * bow - 2.4 * b, 0, 0);
  p.head(-15 + 39 * bow + 1.1 * b, 0, 0);
  for (const Hand side : {L, R}) {
    const bool left = side == L;
    p.arm(side, armWith(REST, {.shrug = 3 + 2 * b, .wrist = V3{-8, 0, 0}}));
    p.reach(side, {.at = {left ? 0.12 : 0.1, left ? 0.02 : 0.03, left ? 0.31 : 0.27}, .space = "hips", .elbow = {0.8, -1, -0.5}, .roll = left ? 40.0 : 58.0});
    knelt(p, side);
  }
  p.fingers(L, 0.34).fingers(R, 0.28);
}

// ---- the moments -----------------------------------------------------------------

constexpr struct { double step = 0.3, shut = 0.32, home = 0.92, all = 1.1; } G;
constexpr struct { double wound = 0.5, off = 0.56, step = 0.76, hold = 0.8, bite = 0.9, let = 1.5, home = 1.86, all = 2.1; } N;
constexpr struct { double one = 0.5, two = 0.6, all = 1.1; } D;
constexpr struct { double one = 0.42, two = 0.82, all = 1.05; } U;
/** Coming back: the hands slow, stop; the one before the face is seen; back onto the heels; the head up; the eyes find somebody. */
constexpr struct { double stop = 1.7, sink = 3.05, down = 4.1, up = 4.45, found = 5.05, all = 6; } B;

/** The great bite: down and back with the hands wide, in with both, the teeth after them; it is worried, and let go. */
void bite(Pose& p, double t) {
  const double wind = pulse(t, 0, 0.42, N.off - 0.02, 0.84), on = pulse(t, N.off - 0.06, N.bite, N.let - 0.05, N.home), grip = pulse(t, N.off + 0.04, N.hold, N.let, N.home), worry = pulse(t, N.bite + 0.02, 1.02, 1.3, N.let);
  // (the head is kept back until the hands have hold, and goes in then)
  const double teeth = pulse(t, N.hold - 0.06, N.bite + 0.04, N.let, N.home), kept = on * (1 - teeth);
  const double shake = worry * sin(TAU * 3.4 * (t - N.bite));
  hungry(p, 0, wind);
  p.hipsOffset.z += 0.36 * on - 0.03 * wind;
  p.hipsOffset.y -= 0.05 * on;
  p.q[Hips].multiply(ry(5 * shake));
  p.spine(27 + 5 * wind + 9 * on - 13 * wind * (1 - on) - 17 * kept + 5 * teeth, 9 * shake, 0);
  p.head(-33 - 11 * wind * (1 - teeth) + 14 * teeth, 15 * shake, 9 * worry);
  for (const Hand side : {L, R}) {
    const bool left = side == L;
    const V3 wide = {left ? 0.44 : 0.47, left ? 0.12 : 0.2, 0.14}, held = {(left ? 0.17 : 0.15) + 0.02 * (left ? shake : -shake), left ? 0.06 : 0.13, 0.42};
    // (one reach that goes from place to place, not one over the other: `mixPose` takes the first alone into the parts of it)
    p.reach(side, {.at = mix3(mix3(paws(side), wide, wind), held, grip), .space = "body", .elbow = mix3(mix3({0.7, -1, -0.2}, {0.8, -0.5, -1}, wind), {1, -0.7, 0}, grip), .roll = lerp(lerp(-55, -40, wind), -66, grip)});
  }
  p.fingers(both, lerp(0.42, 0.12, max(wind, pulse(t, N.off, 0.62, N.hold - 0.06, N.hold))) + 0.4 * grip * smoothstep(N.hold - 0.06, N.hold + 0.04, t));
  const auto [r, high] = stepped(t, N.off, N.step, 0.09);
  const auto [rb, highBack] = stepped(t, N.let + 0.04, N.home - 0.02, 0.05);
  p.foot(R, {.x = -0.105, .y = high + highBack, .z = -0.12 + 0.8 * (r - rb), .pitch = 14 * pulse(t, 0.1, 0.4, N.off, N.off + 0.1), .yaw = 24 - 10 * (r - rb)});
  p.foot(L, {.x = 0.095, .z = 0.1, .pitch = 30 * pulse(t, N.off + 0.06, N.hold, N.let, N.home - 0.1), .yaw = 14});
}
const ClipDef& biting() {
  static const ClipDef whole{.label = "Starved: throw themselves on somebody and bite", .group = "Fight", .duration = N.all, .loop = false, .blow = BlowInfo{.free = N.home, .reach = 0.95, .arc = 40, .by = "body"},
    .fn = [](Pose& p, double t) { bite(p, t); }};
  return whole;
}

const ClipDef& grab() {
  static const ClipDef whole{.label = "Starved: grab", .group = "Fight", .duration = G.all, .loop = false, .blow = BlowInfo{.free = 0.8, .reach = 0.95, .arc = 60, .by = "body"},
    .fn = [](Pose& p, double t) {
      // both hands out from the shoulders, open, and shut on what is there; it is dragged in against the chest
      const double drawn = pulse(t, 0, 0.09, 0.12, 0.24), out = pulse(t, 0.08, G.shut, 0.42, 0.72), hold = pulse(t, 0.42, 0.62, 0.74, G.all);
      const auto [r, y] = stepped(t, 0.1, G.step, 0.07);
      const auto [h, hy] = stepped(t, 0.64, G.home, 0.05);
      hungry(p, 0, 0.35 * drawn + 0.25 * out);
      p.hipsOffset.z += 0.18 * pulse(t, 0.03, 0.37, 0.6, 0.98) - 0.03 * drawn;
      p.spine(27 + 7 * out - 8 * hold - 4 * drawn, -7 * out + 9 * hold, 0);
      p.head(-33 - 8 * out + 2 * hold, 5 * out - 7 * hold, 0);
      for (const Hand side : {L, R}) {
        const bool left = side == L;
        const double wide = pulse(t, 0.06, 0.2, 0.24, 0.36);
        paw(p, side, 0, 0, -0.05 * drawn);
        p.reachOver(side, {.at = {(left ? 0.13 : 0.11) + 0.15 * wide, left ? 0.06 : 0.12, left ? 0.53 : 0.56}, .space = "body", .elbow = {1, -0.7, 0}, .roll = -72, .mix = out});
        p.reachOver(side, {.at = {left ? 0.1 : 0.12, left ? -0.02 : 0.04, 0.27}, .space = "body", .elbow = {1, -0.6, -0.3}, .roll = -60, .mix = hold});
      }
      p.fingers(both, lerp(0.42, 0.06, pulse(t, 0.04, 0.2, G.shut - 0.05, G.shut + 0.03)) + 0.45 * pulse(t, G.shut - 0.04, G.shut + 0.06, 0.76, G.all));
      p.foot(R, {.x = -0.105, .y = y + hy, .z = -0.12 + 0.52 * (r - h), .yaw = 24 - 10 * (r - h)});
      p.foot(L, {.x = 0.095, .z = 0.1, .pitch = 24 * pulse(t, 0.14, 0.32, 0.5, 0.72), .yaw = 14});
    }};
  return whole;
}
/** The grab held back: the head drawn in between the shoulders and both hands open beside them, the elbows behind. */
void poised(Pose& p) {
  hungry(p, 0, 0.75);
  p.spine(24, 0, 0);
  p.head(-34, 0, 5);
  for (const Hand side : {L, R}) {
    const bool left = side == L;
    p.reach(side, {.at = {left ? 0.25 : 0.27, left ? 0.08 : 0.15, left ? 0.17 : 0.2}, .space = "body", .elbow = {0.8, -0.5, -1}, .roll = -64});
  }
  p.fingers(both, 0.05);
}

/** Up from sitting on the heels, seconds: the weight comes over the knees, a foot is set, the legs do it, the other foot comes beside; and a helper's hand has hold from `grip` to `off`. */
constexpr struct { double on = 0.25, knees = 1.0, foot = 1.5, rise = 1.75, up = 2.65, close = 2.95, all = 3.4, grip = 0.95, off = 2.8; } UP;
/** So far ahead of where they sat they stand then. */
constexpr double AHEAD = 0.16;
/** The one who gives a hand, from the one who sits there. */
constexpr struct { double left = 0, ahead = 1.07, yaw = 180; } RAISES;
/** Where the two hands have each other, metres, as the one who gets up has it. */
V3 handed(double t) { const double k = smoothstep(UP.foot, UP.up, t); return {-0.03, 0.8 + 0.2 * k, 0.48 + 0.1 * k}; }
/** Slowly, as somebody does who has not much left: `led` with a hand in another's, else with both on the knee that is up. */
void offHeels(Pose& p, double t, bool led) {
  static const Curve highs = curve({{0, -0.705}, {UP.on, -0.712}, {UP.knees, -0.5}, {UP.foot, -0.485}, {UP.rise, -0.5}, {2.2, -0.27}, {UP.up, -0.05}, {UP.all, -0.03}});
  static const Curve aheads = curve({{0, -0.4}, {UP.on, -0.4}, {UP.knees, -0.02}, {UP.foot, -0.04}, {UP.rise, 0.05}, {2.2, 0.13}, {UP.up, AHEAD - 0.01}, {UP.all, AHEAD}});
  static const Curve folds = curve({{0, 2}, {UP.on, 8}, {0.7, 16}, {UP.knees, 6}, {UP.foot, 5}, {UP.rise + 0.05, 24}, {2.2, 22}, {UP.up, 6}, {UP.all, 2}});
  const double over = smoothstep(UP.on, UP.knees, t), done = smoothstep(2.2, UP.all - 0.1, t), push = pulse(t, UP.foot - 0.35, UP.foot + 0.02, 2.15, 2.6);
  const auto [f, fy] = stepped(t, UP.knees, UP.foot, 0.07);
  const auto [c, cy] = stepped(t, 2.35, UP.close, 0.05);
  // (out of the breath `StarvedDazed` begins with)
  const double b = breath(0, 3) * (1 - smoothstep(0, 0.6, t));
  back(p);
  p.hips(0.035 * pulse(t, UP.on, UP.knees, 1.2, UP.foot + 0.1) * -1 + 0.05 * pulse(t, UP.rise, 2.2, 2.6, UP.close), highs(t), aheads(t), folds(t) - (led ? 9 * push : 0), 0, 2 * pulse(t, UP.knees - 0.2, UP.knees + 0.2, 1.3, UP.foot) - 2.5 * pulse(t, 2.2, 2.55, 2.7, UP.close));
  p.spine(lerp(9, 4, done) - 2.4 * b + 12 * pulse(t, 0.1, 0.55, 0.7, UP.knees) + (led ? 5 : 20) * push, 0, 0);
  // (down at the hands and the knee, and up at last)
  p.head(lerp(-15, 0, done) + 1.1 * b + (led ? -10 : 14) * pulse(t, 0.2, 0.7, 2.0, 2.6) - 6 * pulse(t, 2.4, 2.8, 3.0, UP.all), 0, 0);
  for (const Hand side : {L, R}) {
    const bool left = side == L, own = led && !left;
    p.arm(side, armWith(REST, {.shrug = 3 * (1 - done) + 2 * b, .wrist = V3{-8 * (1 - over), 0, 0}}));
    p.reach(side, {.at = {left ? 0.12 : 0.1, left ? 0.02 : 0.03, left ? 0.31 : 0.27}, .space = "hips", .elbow = {0.8, -1, -0.5}, .roll = left ? 40.0 : 58.0, .mix = 1 - smoothstep(own ? 0.2 : UP.knees - 0.1, own ? 0.6 : UP.foot - 0.1, t)});
    if (own) p.reachOver(R, {.at = spot(p, R, handed(t)), .space = "world", .point = "grip", .elbow = {1, -0.8, -0.6}, .roll = 20, .mix = pulse(t, 0.3, UP.grip, UP.off, UP.all - 0.1)});
    // (one hand on the other, on the knee)
    else p.reachOver(side, {.at = left ? V3{0.1, 0.56, 0.27} : V3{-0.075, 0.612, 0.29}, .space = "world", .elbow = {1, -0.3, -0.5}, .roll = left ? 46.0 : 58.0, .mix = push});
    p.fingers(side, own ? lerp(0.3, 0.75, pulse(t, UP.grip - 0.1, UP.grip + 0.06, UP.off - 0.04, UP.off + 0.1)) : lerp(0.32, 0.45, done));
  }
  p.foot(L, {.x = lerp(KNELT.x, 0.08, f), .y = fy, .z = lerp(KNELT.z, AHEAD + 0.04, f), .pitch = lerp(KNELT.pitch, 0, smoothstep(UP.knees + 0.1, UP.foot, t)), .yaw = lerp(KNELT.yaw, 14, f)});
  p.foot(R, {.x = lerp(-KNELT.x, -0.075, c), .y = cy, .z = lerp(KNELT.z, AHEAD - 0.03, c), .pitch = lerp(lerp(KNELT.pitch, 58, smoothstep(UP.rise, 2.3, t)), 0, smoothstep(2.5, UP.close, t)), .yaw = lerp(KNELT.yaw, 16, c)});
}
/** Stood before somebody who sits there: a step in, bent down to them with a hand out; the weight goes back as they come up. */
void giveHand(Pose& p, double t) {
  const auto [f, fy] = stepped(t, 0.1, 0.42, 0.05);
  const auto [b, by] = stepped(t, 2.95, 3.25, 0.04);
  const double low = smoothstep(0.15, 0.85, t) * (1 - smoothstep(UP.foot, UP.up, t)), pull = pulse(t, UP.foot, 2.1, 2.45, 2.95), k = f - b;
  const V3 h = handed(t);
  stand(p);
  // (onto the foot behind before the one in front goes back)
  const double off = pulse(t, UP.off - 0.08, 3.0, 3.12, UP.all);
  p.hips(-0.03 * k - 0.07 * off, -0.03 - 0.13 * low - 0.04 * pull, 0.13 * k - 0.13 * low - 0.05 * pull - 0.24 * off, 2 + 30 * low + 3 * pull, 0, 0);
  p.spine(1 + 26 * low - 6 * pull, -10 * low - 4 * pull, 0);
  p.head(-2 - 18 * low + 14 * pulse(t, 0.1, 0.5, 2.1, 2.9), 6 * low, 0);
  p.arm(L, armWith(REST, {.swing = -5 - 8 * low, .elbow = 16 + 26 * low})).arm(R, REST);
  p.reachOver(L, {.at = {0.11, 0.0, 0.24}, .space = "hips", .elbow = {0.9, -0.2, -0.8}, .roll = 40, .mix = 0.9 * low});
  p.reachOver(R, {.at = spot(p, R, {-h[0], h[1], RAISES.ahead - h[2]}), .space = "world", .point = "grip", .elbow = {0.8, -1, -0.2}, .roll = 20, .mix = pulse(t, 0.25, UP.grip, UP.off, UP.all - 0.1)});
  p.fingers(R, lerp(0.2, 0.75, pulse(t, UP.grip - 0.1, UP.grip + 0.06, UP.off - 0.04, UP.off + 0.1))).fingers(L, 0.4);
  p.foot(L, {.x = 0.085, .y = fy + by, .z = 0.02 + 0.27 * k, .yaw = 14}).foot(R, {.x = -0.09, .z = -0.06, .pitch = 10 * low, .yaw = 24});
}

ClipDef idle() {
  // the head goes to one thing and at once to the next; the ground is searched, the air is smelled
  const auto look = looks(9, {{0.4, 31, -3}, {1.2, 17, 4}, {1.9, -29, -2}, {2.6, -41, -15}, {4.3, 7, -24}, {5.2, -6, 13}, {6.4, 38, -4}, {7.5, 0, 0}});
  const auto weight = shifts(9, {{1.0, 0.5}, {2.5, -0.5}, {5.4, 0.35}, {7.3, -0.15}});
  const Curve pick = curve({{0, 0}, {0.7, 1}, {1.1, 0.2}, {1.6, 0.9}, {2.4, 0}, {3.1, 1}, {3.5, 0.3}, {4.1, 0.8}, {5.2, 0.1}, {6.1, 1}, {6.6, 0.4}, {7.2, 1}, {8.0, 0}, {9, 0}}, true);
  return {.label = "Starved: restless", .group = "Fight", .duration = 9, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double t = u * 9;
      const Shift w = weight(u);
      const double wipe = pulse(t, 2.9, 3.3, 3.75, 4.3), belly = pulse(t, 5.0, 5.5, 6.5, 7.2), k = pick(t), k1 = pick(t - 0.55);
      hungry(p, 0.6 * (breath(u, 5) - breath(0, 5)), 0.16 * w.dip);
      shiftWith(p, w);
      // the hands work at nothing, each by itself; the back of one goes over the mouth, the other digs into the belly
      paw(p, L, -0.03 * k1, 0.05 * k, -0.04 * k1), paw(p, R, -0.04 * k, 0.045 * k1, 0.035 * k);
      p.reachOver(R, {.at = {-0.02 + 0.07 * smoothstep(3.3, 3.75, t), -0.06, 0.085}, .space = "mouth", .elbow = {1, -0.7, 0.2}, .roll = 10, .mix = wipe});
      p.reachOver(L, {.at = {0.03, 0.12 + 0.012 * sin(TAU * 1.5 * t) * belly, 0.2}, .space = "hips", .elbow = {1, -0.6, -0.2}, .roll = -20, .mix = belly});
      p.fingers(L, 0.3 + 0.35 * k1 + 0.15 * belly).fingers(R, 0.28 + 0.4 * k);
      p.foot(R, {.x = -0.105, .z = -0.12, .pitch = 13 * clamp(w.k * 2, 0, 1), .yaw = 24});
      lookWith(p, look(u), 0.24, 0);
    }};
}

ClipDef walk() {
  const Going& g = walkOf();
  const PoseFn steps = going(g);
  const auto at = legs(g);
  const double D4 = PACES * g.time;
  const auto look = looks(D4, {{0.2, 26, -8}, {0.95, 9, -16}, {1.6, -30, -4}, {2.4, -12, 4}, {3.0, 0, 0}});
  const Curve pick = curve({{0, 0}, {0.6, 1}, {1.0, 0.25}, {1.5, 0.95}, {2.1, 0.05}, {2.7, 0.8}, {D4, 0}}, true);
  return {.label = "Starved: walk", .group = "Move", .duration = PACES * g.time, .loop = true, .speed = g.speed, .paced = true, .fine = true,
    .fn = [=, lean = g.lean[1]](Pose& p, double t, double u) {
      const double s = fmod(u * PACES, 1), a = s * TAU, k = pick(u * D4), k1 = pick(u * D4 - 0.4);
      steps(p, t, s);
      const HipsAt h = at(paceOf(p.manner)).hips(s);
      p.spine(lean + 5 + 2.5 * cos(2 * a - 1.2), -h.yaw + 9 * cos(a - 0.2), -1.2 * h.roll);
      p.head(-37 - 3 * cos(2 * a - 1.6), -7 * cos(a - 0.2), 0.3 * h.roll);
      for (const Hand side : {L, R}) {
        const bool left = side == L;
        const double c = (left ? -1 : 1) * cos(a - 0.4);
        p.arm(side, {.raise = -58, .swing = 30, .elbow = 86, .shrug = 9 + 2 * c, .wrist = {14 + 8 * c, 0, 0}});
        paw(p, side, -0.03 * (left ? k1 : k), 0.03 * (left ? k : k1) + 0.012 * cos(2 * a - 0.9), 0.055 * c);
      }
      p.fingers(L, 0.28 + 0.35 * k1).fingers(R, 0.28 + 0.35 * k);
      lookWith(p, look(u), 0.2, 0);
    }};
}

ClipDef run() {
  const Going& g = runOf();
  const PoseFn steps = going(g);
  const Curve lurch = curve({{0, 0}, {1.3, 0}, {1.75, 1}, {2.3, -0.45}, {2.9, 0}, {PACES, 0}});
  return {.label = "Starved: run at somebody", .group = "Move", .duration = PACES * g.time, .loop = true, .speed = g.speed, .paced = true, .fine = true,
    .fn = [=](Pose& p, double t, double u) {
      const double s = u * PACES, k = lurch(s);
      steps(p, t, fmod(s, 1));
      // the feet are not looked after: one comes down badly, the shoulders go over it, an arm is flung out, and they run on
      p.q[Spine].multiply(ry(-3 * k)).multiply(rz(7 * k)), p.q[Chest].multiply(ry(-7 * k)).multiply(rx(6 * abs(k))).multiply(rz(5 * k));
      p.q[Head].multiply(rx(-17 - 5 * abs(k))).multiply(rz(-9 * k));
      p.fingers(both, 0.3 + 0.16 * sin(TAU * s + 1));
    }};
}

ClipDef eatDown() {
  return {.label = "Starved: down onto the food", .group = "Act", .duration = D.all, .loop = false,
    .fn = [](Pose& p, double t) {
      // the legs are let go and the hands are there first
      const double k = smoothstep(0.08, D.two, t), fall = dropped(t - 0.06, D.two - 0.06), onto = smoothstep(0.12, 0.62, t);
      hungry(p);
      mixPose(p, [](Pose& q) { bent(q, 0); }, k);
      p.hips(0, lerp(-0.1, OVER.y, fall) - 0.018 * settle(t - D.two, 3, 9), lerp(-0.055, OVER.z, k), lerp(17, OVER.pitch, k), 0, 3 * pulse(t, 0.2, 0.45, 0.5, 0.7));
      for (const Hand side : {L, R}) {
        p.arm(side, armWith(REST, {.shrug = 9, .wrist = V3{lerp(16, side == L ? 22 : -34, k), 0, 0}}));
        paw(p, side);
        p.reachOver(side, {.at = food(side), .space = "world", .elbow = {1, -0.2, -0.5}, .roll = -62, .mix = onto});
        lips(p, side, side == L ? lifted(0.5) * smoothstep(0.72, D.all, t) : 0);
      }
      p.fingers(both, lerp(0.42, 0.15, pulse(t, 0.05, 0.3, 0.55, 0.75)) + 0.12 * smoothstep(0.7, 1, t));
      const auto [r, high] = stepped(t, 0.14, D.one, 0.04);
      const auto [l, ly] = stepped(t, 0.24, D.two, 0.04);
      p.foot(R, {.x = lerp(-0.105, -KNELT.x, r), .y = high, .z = lerp(-0.12, KNELT.z, r), .pitch = lerp(0, KNELT.pitch, smoothstep(0.1, D.one, t)), .yaw = lerp(24, KNELT.yaw, r)});
      p.foot(L, {.x = lerp(0.095, KNELT.x, l), .y = ly, .z = lerp(0.1, KNELT.z, l), .pitch = lerp(0, KNELT.pitch, smoothstep(0.2, D.two, t)), .yaw = lerp(14, KNELT.yaw, l)});
    }};
}

ClipDef eat() {
  // the handfuls through the loop: a stop once, as the head comes up to see who is there
  const Curve mouthfuls = curve({{-0.9, -0.95}, {0, 0}, {1.6, 1.75}, {2.9, 3.18}, {3.25, 3.42}, {3.75, 3.5}, {4.0, 3.62}, {FED, HANDFULS}, {FED + 1.6, HANDFULS + 1.75}});
  // is there somebody who wants it?
  const auto seen = looks(FED, {{0.1, 0, 0}, {3.2, 34, 4}, {3.68, -20, 3}, {4.05, 0, 0}});
  return {.label = "Starved: eat off the ground", .group = "Act", .duration = FED, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double t = u * FED, up = pulse(t, 3.05, 3.34, 3.8, 4.25);
      eating(p, mouthfuls(t), up, breath(u, 4));
      lookWith(p, seen(u), 0.2, 0);
    }};
}

ClipDef eatUp() {
  return {.label = "Starved: up from the food", .group = "Act", .duration = U.all, .loop = false,
    .fn = [](Pose& p, double t) {
      // disturbed: the hands push off and the legs are under them at once
      const double k = smoothstep(0.14, 0.86, t);
      const auto [r, high] = stepped(t, 0.08, U.one, 0.05);
      const auto [l, ly] = stepped(t, U.one + 0.06, U.two, 0.05);
      bent(p, 0, 0.8 * pulse(t, 0, 0.2, 0.4, 0.8));
      mixPose(p, [](Pose& q) { hungry(q); }, k);
      p.hips(-0.05 * pulse(t, 0.36, 0.52, 0.6, 0.9), lerp(OVER.y, -0.1, smoothstep(0.08, 0.86, t)), lerp(OVER.z, -0.055, k) + 0.09 * pulse(t, 0.1, 0.4, 0.5, 0.95), lerp(OVER.pitch, 17, k) + 9 * pulse(t, 0.1, 0.4, 0.5, 0.9), 0, 0);
      for (const Hand side : {L, R}) {
        p.arm(side, armWith(REST, {.shrug = 9, .wrist = V3{lerp(side == L ? 22 : -34, 16, k), 0, 0}}));
        p.fingers(side, lerp(side == L ? 0.75 : 0.5, 0.42, k));
        paw(p, side);
        p.reachOver(side, {.at = food(side), .space = "world", .elbow = {1, -0.2, -0.5}, .roll = -62, .mix = 1 - smoothstep(0.22, 0.6, t)});
        lips(p, side, side == L ? lifted(0.5) * (1 - smoothstep(0, 0.32, t)) : 0);
      }
      p.foot(R, {.x = lerp(-KNELT.x, -0.105, r), .y = high, .z = lerp(KNELT.z, -0.12, r), .pitch = lerp(KNELT.pitch, 0, smoothstep(0.3, 0.72, t)), .yaw = lerp(KNELT.yaw, 24, r)});
      p.foot(L, {.x = lerp(KNELT.x, 0.095, l), .y = ly, .z = lerp(KNELT.z, 0.1, l), .pitch = lerp(KNELT.pitch, 0, smoothstep(U.one, U.two, t)), .yaw = lerp(KNELT.yaw, 14, l)});
    }};
}

ClipDef comeBack() {
  // the handfuls come slower and stop, one hand still at the mouth; it is held off and seen; then the weight goes back
  const Curve had = curve({{-0.9, -0.95}, {0, 0}, {0.55, 0.52}, {1.1, 0.98}, {B.stop, 1.42}, {2.1, 1.5}, {B.all, 1.5}});
  const Curve chest = curve({{0, 0}, {B.stop, 0}, {2.5, 0.22}, {B.sink, 0.3}, {B.down, 1}, {B.all, 1}}), heels = curve({{0, 0}, {2.75, 0}, {3.4, 0.45}, {B.down, 1}, {4.3, 1.01}, {B.all, 1}});
  return {.label = "Starved: fed, and themselves again", .group = "Feel", .duration = B.all, .loop = false, .holds = true,
    .fn = [=](Pose& p, double t) {
      const double k = chest(t), h = heels(t), b = breath(clamp((t - B.stop) / (B.all - B.stop), 0, 1), 2), up = smoothstep(B.up, B.found + 0.1, t);
      bent(p, had(t), 0.3 * smoothstep(1.2, 2.2, t));
      const double y = p.hipsOffset.y, z = p.hipsOffset.z;
      // the shoulders fall with a long breath, and a second one comes in as the head lifts
      mixPose(p, [&](Pose& q) { back(q, b, 1 - up); }, k);
      p.hipsOffset.y = lerp(y, -0.705, h), p.hipsOffset.z = lerp(z, -0.4, h);
      p.q[Head].multiply(rx(7 * pulse(t, 2.0, 2.5, 3.0, 3.8))).multiply(ry(-4 * pulse(t, 2.0, 2.5, 3.2, 3.9) + 3.5 * settle(t - B.found, 0.9, 3))).multiply(rz(3 * pulse(t, B.up, B.found, 5.4, B.all)));
      for (const Hand side : {L, R}) {
        const bool left = side == L;
        const double own = lifted(had(t) + (left ? 0.5 : 0)), rest = left ? smoothstep(2.9, B.down + 0.05, t) : smoothstep(3.3, B.down + 0.35, t);
        p.arm(side, armWith(REST, {.shrug = lerp(9, 3, k) + 2.4 * b * k, .wrist = V3{lerp(lerp(-34, 22, own), -8, rest), 0, 0}}));
        p.reach(side, {.at = food(side), .space = "world", .elbow = {1, -0.2, -0.5}, .roll = -62});
        lips(p, side, own);
        // the right hand is taken from the mouth and turned to the eyes, open
        if (!left) p.reachOver(R, {.at = {0.0, -0.17, 0.25}, .space = "mouth", .elbow = {0.9, -1, 0}, .roll = 64, .mix = smoothstep(1.95, 2.6, t)});
        p.reachOver(side, {.at = {left ? 0.12 : 0.1, left ? 0.02 : 0.03, left ? 0.31 : 0.27}, .space = "hips", .elbow = {0.8, -1, -0.5}, .roll = left ? 40.0 : 58.0, .mix = rest});
        p.fingers(side, left ? lerp(0.5, 0.34, rest) : lerp(lerp(0.7, 0.14, smoothstep(2.1, 2.7, t)), 0.28, rest));
        knelt(p, side);
      }
    }};
}

ClipDef dazed() {
  // at the one who fed them; round at a place they do not know; down at their own hands; and back to that face
  const auto look = looks(10, {{1.2, 3, 2}, {2.4, 30, 5}, {3.7, -26, 3}, {5.4, 2, -30}, {7.6, 0, 0}});
  const auto weight = shifts(10, {{2.8, 0.25}, {6.4, -0.2}});
  return {.label = "Themselves again, and not knowing where", .group = "Feel", .duration = 10, .loop = true,
    .fn = [=](Pose& p, double, double u) {
      const double t = u * 10;
      const Shift w = weight(u);
      const double b = breath(u, 3), turn = pulse(t, 5.3, 6.0, 6.9, 7.8);
      back(p, b);
      p.hipsOffset.x += 0.012 * w.k;
      p.reach(R, {.at = {0.1 - 0.01 * turn, 0.03 + 0.075 * turn, 0.27 + 0.03 * turn}, .space = "hips", .elbow = {0.8, -1, -0.5}, .roll = 58 + 14 * turn});
      p.fingers(R, 0.28 - 0.16 * turn);
      lookWith(p, look(u), 0.16, 0);
    }};
}

/** (the left foot lands as a stride begins, the right one half a stride on) */
List<ClipMark> paces(double time) {
  List<ClipMark> steps;
  for (int i = 0; i < 2 * PACES; i++) steps.push_back({(i * time) / 2, "step", i % 2 ? RightFoot : LeftFoot});
  return steps;
}
List<ClipMark> bitten(double from) {
  List<ClipMark> marks = {{N.step, "step", RightFoot}, {N.hold, "reach", LeftHand}, {N.hold, "reach", RightHand}, {N.bite, "strike", Head}, {N.let, "release", LeftHand}, {N.let, "release", RightHand}, {N.home - 0.02, "step", RightFoot}};
  for (ClipMark& m : marks) m.t = m.t - from;
  return marks;
}

}  // namespace

const Named<ClipDef>& STARVED() {
  static const Named<ClipDef> defs = [] {
    Named<ClipDef> all{{"StarvedIdle", idle()}, {"StarvedWalk", walk()}, {"StarvedRun", run()}, {"StarvedGrab", grab()}};
    all.take(inThree("StarvedGrab", {.label = "Starved: grab", .of = grab(), .ready = 0.32, .at = [](double t) { return 0.09 * smoothstep(0, 0.32, t); }, .from = 0.09, .blend = 0.2, .blow = {.free = 0.71, .reach = 0.95, .arc = 60, .by = "body"},
      .wound = poised}));
    all.take({{"StarvedBite", biting()}});
    all.take(inThree("StarvedBite", {.label = "Starved: bite", .of = biting(), .ready = 0.55, .at = [](double t) { return N.wound * smoothstep(0, 0.55, t); }, .from = N.wound, .blend = 0.12, .blow = {.free = N.home - N.wound, .reach = 0.95, .arc = 40, .by = "body"},
      .wound = [](Pose& p) { bite(p, N.wound); }}));
    all.take({{"StarvedEatDown", eatDown()}, {"StarvedEat", eat()}, {"StarvedEatUp", eatUp()}, {"StarvedReturn", comeBack()}, {"StarvedDazed", dazed()}});
    const V3 there{0, 0, AHEAD};
    all.take({{"KneesUp", {.label = "Get up slowly, off the heels", .group = "Act", .duration = UP.all, .loop = false, .ends = there, .sized = true, .fn = [](Pose& p, double t) { offHeels(p, t, false); }, .body = 0}},
      {"HandUpGive", {.label = "Give a hand to somebody who sits there", .group = "Act", .duration = UP.all, .loop = false, .with = {{"HandUpTake", RAISES.left, RAISES.ahead, RAISES.yaw}}, .sized = true, .fn = [](Pose& p, double t) { giveHand(p, t); }, .body = 0}},
      {"HandUpTake", {.label = "Get up off the heels with a hand", .group = "Act", .duration = UP.all, .loop = false, .ends = there, .with = {{"HandUpGive", RAISES.left, RAISES.ahead, RAISES.yaw}}, .sized = true, .fn = [](Pose& p, double t) { offHeels(p, t, true); }, .body = 0}}});
    return all;
  }();
  return defs;
}

const Named<List<ClipMark>>& STARVED_MARKS() {
  static const Named<List<ClipMark>> all{
    {"StarvedWalk", paces(walkOf().time)}, {"StarvedRun", paces(runOf().time)},
    {"StarvedGrab", {{0.27, "strike", RightHand}, {G.step, "step", RightFoot}, {G.home, "step", RightFoot}}},
    {"StarvedGrabStrike", {{0.18, "strike", RightHand}, {G.step - 0.09, "step", RightFoot}, {G.home - 0.09, "step", RightFoot}}},
    {"StarvedBite", bitten(0)},
    {"StarvedBiteStrike", bitten(N.wound)},
    {"StarvedEatDown", {{D.one, "land", RightLowerLeg}, {D.two, "land", LeftLowerLeg}, {0.62, "reach", RightHand}}},
    {"StarvedEatUp", {{U.one, "step", RightFoot}, {U.two, "step", LeftFoot}}},
    {"KneesUp", {{UP.foot, "step", LeftFoot}, {UP.close, "step", RightFoot}}},
    {"HandUpGive", {{0.42, "step", LeftFoot}, {UP.grip, "reach", RightHand}, {UP.off, "release", RightHand}, {3.25, "step", LeftFoot}}},
    {"HandUpTake", {{UP.grip, "reach", RightHand}, {UP.foot, "step", LeftFoot}, {UP.off, "release", RightHand}, {UP.close, "step", RightFoot}}},
  };
  return all;
}

}  // namespace fx::anim
