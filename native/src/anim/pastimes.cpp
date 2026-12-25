#include "pastimes.h"

#include "../core/math.h"
#include "../props/oddments.h"
#include "../props/pastimes.h"
#include "arts.h"
#include "chores.h"
#include "living.h"
#include "rites.h"
#include "story.h"

/**
 * What few do and somebody does: two flags that spell, a bubble of glass at the end of a pipe, the bar of a detonator; a
 * rope skipped over, a kite let up, the bagpipes and the accordion; a chest listened to; a rod that finds water, litter
 * picked up without bending, leaves blown next door. Each is posed to its thing
 * (`props/oddments.cpp`, `props/pastimes.cpp`).
 */
namespace fx::anim {

double pastimes::drawn(double u) {
  static const Curve c = curve({{0, 0.05}, {0.24, 0.92}, {0.47, 0.12}, {0.58, 0.55}, {0.69, 0.2}, {0.8, 0.62}, {1, 0.05}}, true);
  return c(u);
}

namespace {

using arts::add;
using arts::tall;
using pastimes::drawn;
using props::ACCORDION;
using props::BAGPIPES;
using props::DETONATOR;
using props::GLASSPIPE;
using props::SKIPROPE;

/** Where the litter lies. */
constexpr V3 LITTER = {-0.13, 0, 0.62};
/** The mouth of what it is put into. */
constexpr V3 BIN = {0.42, 0.72, 0.8};
/** Where the box of the detonator stands. */
constexpr V3 BOX = {0, 0, 0.1};
/** The breast that is listened to: whoever it is stands or sits here, face to face. */
constexpr V3 CHEST = {0, 1.27, 0.5};

/** How far down the bar of the detonator is, by the second. */
double driven(double t) { static const Curve c = curve({{0, 0}, {1.62, 0}, {1.74, 0.12}, {PASTIMES.Plunge.down, 1}, {4.6, 1}}); return c(t); }
/** How far the glass is blown, and how hard it is blown into. */
double blown(double t) { static const Curve c = curve({{0, 0.12}, {0.7, 0.12}, {1.5, 0.42}, {2.3, 0.62}, {3.5, 0.55}, {4.3, 0.85}, {5, 1}, {6.2, 0.7}, {7.4, 0.16}, {8, 0.12}}); return c(t); }
double puffing(double t) {
  double k = 0;
  for (const auto& [a, b] : PASTIMES.Blow.puffs) k = max(k, pulse(t, a - 0.12, a + 0.1, b - 0.15, b + 0.1));
  return k;
}
/** How hard the bag of the pipes is pressed. */
double squeezed(double u) { return 0.5 + 0.5 * sin(u * TAU * 2 + 0.5); }
/** How far the rod dips, over its loop: a tremble first, and then it is sure. */
double dips(double u) { static const Curve c = curve({{0, 0}, {0.42, 0}, {0.47, 0.14}, {0.5, 0.05}, {0.62, 1}, {0.82, 1}, {0.95, 0.04}, {1, 0}}, true); return c(u); }
/** How the kite slips and comes back. */
double slip(double u) { return 0.5 * sin(u * TAU) + 0.32 * sin(u * TAU * 2 + 1); }

/** The clips of signals, glass and games. */
void games(Named<ClipDef>& d) {
  constexpr int LETTERS = int(PASTIMES.Signal.word.size());
  d["Signal"] = {.label = "Signal with two flags", .group = "Act", .duration = PASTIMES.Signal.letter * LETTERS, .loop = true,
    .fn = [] {
      // each arm straight from the shoulder to one of the eight places, quickly, and held there to be read; the flag goes on in
      // the way of the arm; between two words both hang down
      const auto way = [](int hand) {
        constexpr double each = PASTIMES.Signal.letter, end = each * LETTERS;
        List<V2> keys{{0, hand ? 360.0 : 0.0}};
        for (int i = 0; i < LETTERS; i++) {
          const double at = PASTIMES.Signal.word[i][hand] * 45;
          keys.push_back({i * each + 0.32, at}), keys.push_back({min(end, (i + 1) * each), at});
        }
        return curve(keys);
      };
      const Curve right = way(0), left = way(1);
      return [=](Pose& p, double t, double u) {
        const auto high = [](double a) { return clamp(1 - abs(a - 180) / 90, 0, 1); };
        const double r = right(t), l = left(t), hr = high(r), hl = high(l);
        stand(p);
        p.hips(0, -0.012, 0, 0, 0, 0);
        p.spine(-1 + 0.5 * breath(u, 2), 0, 1.6 * (hr - hl));
        p.head(-1, 0, 0);
        for (Hand side : {L, R}) {
          // round from straight down by the right hand: to the right, up, to the left. `arm` is the way of the arm, `thumb` its side, the palm being ahead all the way
          const double s = side == L ? 1 : -1, a = (side == L ? l : r) * DEG, h = side == L ? hl : hr, hang = clamp(1 - 6 * pow(sin(a / 2), 2), 0, 1), c = cos(55 * DEG), k = sin(55 * DEG);
          const V3 arm = {-sin(a), -cos(a), 0}, thumb = {s * cos(a), -s * sin(a), 0};
          p.arm(side, rest({.shrug = 2 + 13 * h}));
          const V3 hand = add({s * (0.185 - 0.02 * h), 1.425 + 0.05 * h, 0.03}, unit({arm[0], arm[1], 0.16 + 0.1 * hang}), 0.545);
          p.reach(side, {.at = at(side, add(hand, {s * 0.05 * hang, 0, 0.03 * hang})), .space = "world", .point = "grip", .elbow = {0.5, -0.4 + 0.2 * h, -0.8}});
          p.grip(side, {.up = unit({arm[0] * c + thumb[0] * k, arm[1] * c + thumb[1] * k, 0.12}), .fwd = {arm[0] * k - thumb[0] * c, arm[1] * k - thumb[1] * c, 0}});
        }
        p.fingers(both, 1);
        p.foot(L, {.x = 0.09, .z = 0, .yaw = 16});
        p.foot(R, {.x = -0.09, .z = 0, .yaw = 16});
      };
    }()};

  d["Blow"] = {.label = "Blow glass", .group = "Work", .duration = 8, .loop = true,
    .fn = [] {
      // the pipe from the lips down and ahead, the glass at its end near the ground: blown into, the cheeks round, and all the
      // while turned between the fingers, or the bubble would run off to one side; lowered to look how it has come out
      const Curve low = curve({{0, 1}, {0.35, 0.2}, {0.6, 0}, {2.4, 0}, {2.7, 0.55}, {3.1, 0.55}, {3.4, 0}, {5.1, 0}, {5.5, 1}, {7.3, 1}, {8, 1}});
      return [=](Pose& p, double t, double u) {
        const double k = clamp(low(t), 0, 1), f = puffing(t), K = p.size, s = sin(u * TAU);
        stand(p);
        weigh(p, 0.25 + 0.12 * s);
        const double bent = 10 + 3 * f, nod = 12 + 6 * k;
        p.hips(0.01 + 0.004 * s, -0.045 - 0.01 * f, -0.02, 3, 0, 0);
        p.spine(bent - 2 * k, 0, 0);
        p.head(nod, 0, 0);
        // along the pipe, from the glass to the mouth; what is square to it, to the left and over it
        const V3 pipe = unit({-0.15, 0.62 + 0.1 * k, -0.8}), left = unit({1, 0.15 / (0.62 + 0.1 * k), 0}), over = unit({0, -pipe[2], pipe[1]}), lips = {0.012 * k, -0.095 * k, 0.004 / K + 0.02 * k};
        const V3 atR = add(lips, pipe, -GLASSPIPE.mouth / K), atL = add(atR, pipe, GLASSPIPE.other / K);
        // turned: over and back, the two hands together
        const double roll = 24 * DEG * sin((t * TAU) / 1.6);
        const auto about = [&](double a) -> V3 { return {left[0] * cos(a) + over[0] * sin(a), left[1] * cos(a) + over[1] * sin(a), left[2] * cos(a) + over[2] * sin(a)}; };
        p.arm(R, rest({.shrug = 4})).arm(L, rest({.shrug = 1}));
        p.reach(R, {.at = at(R, headed(atR, 3 + bent - 2 * k + nod, 0)), .space = "mouth", .point = "grip", .elbow = {1, -0.8, -0.1}});
        p.grip(R, {.up = pipe, .fwd = about(40 * DEG + roll)});
        p.reach(L, {.at = at(L, headed(atL, 3 + bent - 2 * k + nod, 0)), .space = "mouth", .point = "grip", .elbow = {0.9, -0.9, -0.1}});
        p.grip(L, {.up = pipe, .fwd = about(142 * DEG + roll)});
        p.fingers(both, 0.92);
        p.foot(L, {.x = 0.1, .z = 0.11, .yaw = 14});
        p.foot(R, {.x = -0.09, .z = -0.1, .yaw = 24});
      };
    }()};

  d["Plunge"] = {.label = "Push the plunger", .group = "Act", .duration = 4.6, .loop = false,
    .fn = [] {
      // down to the bar with both hands; a look along the wires, one behind, a breath; and down with the whole body on it, the
      // head in the shoulders and the eyes shut before it has happened; then up, slowly, to see whether it has
      constexpr double down = PASTIMES.Plunge.down;
      const Curve bend = curve({{0, 0}, {0.6, 0.75}, {0.9, 0.8}, {1.6, 0.7}, {1.72, 0.74}, {down, 1.22}, {2.9, 1.25}, {3.5, 0.6}, {4.2, 0.03}, {4.6, 0}});
      const Curve duck = curve({{0, 0}, {1.75, 0}, {down + 0.05, 1}, {2.9, 0.95}, {3.5, 0.2}, {4.6, 0}});
      const Curve eyes = curve({{0, 0}, {0.7, 0}, {0.95, 1}, {1.2, 0.9}, {1.5, 0}, {4.6, 0}});
      return [=](Pose& p, double t) {
        const double K = p.size, b = clamp(bend(t), 0, 1.3), h = clamp(duck(t), 0, 1), g = driven(t), big = tall(p), on = smoothstep(0.18, 0.62, t) * (1 - smoothstep(2.95, 3.5, t)), e = eyes(t), look = pulse(t, 3.3, 3.9, 4.6, 5);
        stand(p);
        p.hips(0, -0.03 - (0.21 + 0.055 * max(-0.9, big)) * b, -0.03 - 0.09 * b, 8 + 21 * b, 0, 0);
        p.spine(4 + 25 * b + 5 * h, 7 * e, 0);
        p.head(-3 - 28 * b * (1 - h) + 17 * h - 4 * look, 30 * e, 0);
        for (Hand side : {L, R}) {
          const double s = side == L ? 1 : -1, y = DETONATOR.bar - DETONATOR.down * g;
          p.arm(side, rest({.shrug = 3 + 15 * h}));
          p.reach(side, {.at = at(side, {(s * DETONATOR.apart) / 2, y + 0.006, BOX[2] + DETONATOR.ahead}, K), .space = "world", .point = "grip", .elbow = {0.9, -0.1, -0.6}, .mix = on});
          p.grip(side, {.up = {-s, 0, 0}, .fwd = unit({0, -0.55, 0.85}), .mix = smoothstep(0.35, 0.85, on)});
        }
        p.fingers(both, lerp(0.35, 1, smoothstep(0.75, 1, on)));
        p.foot(L, {.x = 0.13, .z = 0.03, .yaw = 20});
        p.foot(R, {.x = -0.13, .z = -0.03, .yaw = 20});
      };
    }()};

  d["SkipRope"] = {.label = "Skip a rope", .group = "Move", .duration = PASTIMES.SkipRope.turn, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // both feet off the ground as the rope goes under them, no higher than it needs; the wrists turn it, the elbows stay at
      // the ribs, and what comes down lands on the balls of the feet
      constexpr double air = 0.2;  // of the round, each way from the middle of the jump
      const double d = abs(mod(u + 0.5, 1) - 0.5), y = d < air ? 0.049 * (1 - pow(d / air, 2)) : -0.06 * sin((PI * (d - air)) / (1 - 2 * air));
      const double a = u * TAU, off = max(0, y), give = max(0, -y) / 0.06;
      stand(p);
      p.hips(0, y - 0.03, 0.004, 3 + 3 * give, 0, 0);
      p.spine(1 + 2.5 * give, 0, 0);
      p.head(1 - 2 * give, 0, 0);
      for (Hand side : {L, R}) {
        const double s = side == L ? 1 : -1;
        p.arm(side, rest({.shrug = 2 + 2 * give}));
        // the fists go round a small ring, half a turn ahead of the rope
        p.reach(side, {.at = at(side, {(s * SKIPROPE.apart) / 2, 0.985 + 0.55 * y + 0.014 * cos(a), 0.17 + 0.016 * sin(a)}), .space = "world", .point = "grip", .elbow = {0.3, -0.9, -0.8}});
        p.grip(side, {.up = unit({s, 0.0, 0}), .fwd = {0, 0, 1}});
      }
      p.fingers(both, 0.96);
      const double toe = 16 + 22 * smoothstep(0, 0.02, off), pitch = lerp(4, toe, clamp(off / 0.02 + 0.35, 0, 1));
      p.foot(L, {.x = 0.055, .y = off, .z = 0.01, .pitch = pitch, .yaw = 8});
      p.foot(R, {.x = -0.055, .y = off, .z = -0.01, .pitch = pitch, .yaw = 8});
    }};

  d["FlyKite"] = {.label = "Fly a kite", .group = "Act", .duration = 6, .loop = true,
    .fn = [] {
      // the reel up before the shoulder, the other hand on the line now and then; leant back a little against the pull, a step
      // of the weight after the kite when it slips, a tug to bring it back, and the face up all the time
      const Curve tug = curve({{0, 0}, {0.3, 0}, {0.36, 1}, {0.44, 0.1}, {0.5, 0.9}, {0.6, 0}, {1, 0}}, true);
      return [=](Pose& p, double, double u) {
        const double w = slip(u), k = tug(u), K = p.size, b = breath(u, 2);
        stand(p);
        weigh(p, 0.5 * w);
        p.hips(0.012 * w, -0.03 - 0.012 * k, -0.035 - 0.012 * k, -3 - 2 * k, 3 * w, 0);
        p.spine(-5 - 3 * k + 0.5 * b, 4 * w, 0);
        p.head(-23 + 2 * k, 4 * w, 0);
        p.arm(R, rest({.shrug = 5})).arm(L, rest({.shrug = 4}));
        const V3 reel = {-0.13 + 0.01 * w, 1.36 - 0.05 * k + 0.004 * b, 0.42 - 0.06 * k};
        p.reach(R, {.at = at(R, reel), .space = "world", .point = "grip", .elbow = {0.6, -1, 0}});
        p.grip(R, {.up = {0, 1, 0}, .fwd = {0, 0, 1}});
        // the left has the line a forearm further up
        p.reach(L, {.at = at(L, add(reel, {0.012, 0.16 / K, 0.145 / K})), .space = "world", .point = "pinch", .along = unit({-0.5, 0.62, 0.5}), .elbow = {0.9, -0.9, 0}, .roll = 30});
        p.fingers(R, 0.95).fingers(L, 0.75, 0.6, 0.55);
        p.foot(L, {.x = 0.08, .z = 0.09, .yaw = 12});
        p.foot(R, {.x = -0.08, .z = -0.1, .yaw = 26});
      };
    }()};
}

/** The clips of music. */
void music(Named<ClipDef>& d) {
  d["PlayBagpipes"] = {.label = "Play the bagpipes", .group = "Act", .duration = 4, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // upright, the bag under the left arm and the drones on that shoulder: the elbow presses while the mouth takes breath, the
      // mouth blows while the elbow rests, so the pipes never stop; the fingers are busy, one foot has the beat
      const double q = squeezed(u), K = p.size, beat = max(0, sin(u * TAU * 4));
      stand(p);
      weigh(p, -0.35);
      p.hips(-0.008, -0.02, 0, -1, 3, 0);
      p.spine(-2 - 1.5 * (1 - q), 2, 1.5 * q);
      p.head(4, 6, 2);
      // the lips have the end of the blowpipe; the chanter stands plumb under it
      const auto [mx, my, mz] = BAGPIPES.mouth;
      const V3 chanter = {-mx, -my, -mz + 0.006 / K};
      const double bent = 1 - 1.5 * (1 - q);
      p.arm(R, rest({.shrug = 1})).arm(L, rest({.shrug = 3}));
      p.reach(R, {.at = at(R, headed(chanter, bent, 11)), .space = "mouth", .point = "grip", .elbow = {0.9, -1, -0.2}});
      p.grip(R, {.up = {0, 1, 0}, .fwd = {0, 0, 1}});
      p.reach(L, {.at = at(L, headed(add(chanter, {0.004, BAGPIPES.other, 0}), bent, 11)), .space = "mouth", .point = "grip", .elbow = {1.35 - 0.3 * q, -0.75, -0.1}});
      p.grip(L, {.up = {0, 1, 0}, .fwd = unit({-0.6, 0, 0.8})});
      const auto tap = [&](double n, double o) { return 0.16 * max(0, sin(u * TAU * n + o)); };
      p.fingers(R, 0.86 - tap(6, 0.4), 0.8 - tap(10, 1.1), 0.75).fingers(L, 0.84 - tap(8, 2), 0.78 - tap(6, 3), 0.75);
      p.foot(L, {.x = 0.1, .z = 0.05, .pitch = -7 * beat, .yaw = 22});
      p.foot(R, {.x = -0.07, .z = -0.03, .yaw = 18});
    }};

  d["PlayAccordion"] = {.label = "Play the accordion", .group = "Act", .duration = 4, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // the case before the belly, its right end held still at the keys and the left drawn out from it and pushed home again; the
      // body goes with the bellows, from one foot to the other, and the head after it
      const double k = drawn(u), after = drawn(u - 0.05), w = 2 * after - 0.9, K = p.size, beat = max(0, sin(u * TAU * 4));
      stand(p);
      weigh(p, 0.45 * w);
      p.hips(0.014 * w, -0.03 - 0.008 * beat, 0.004, -1, 4 * w, 0);
      p.spine(-2 - 2 * after, 2 * w, 2.5 * w);
      p.head(5, 7 * w, 3 * w);
      const V3 keys = {-0.168 * K, 1.17 * K, 0.215 * K};
      const double x = ACCORDION.apart + ACCORDION.drawn * k;
      p.arm(R, rest({.shrug = 3})).arm(L, rest({.shrug = 2 + 2 * k}));
      p.reach(R, {.at = at(R, keys, K), .space = "world", .point = "grip", .elbow = {1, -0.9, -0.4}});
      p.grip(R, {.up = {0, 1, 0}, .fwd = {0, 0, 1}});
      p.reach(L, {.at = at(L, add(keys, {x, 0, 0}), K), .space = "world", .point = "grip", .elbow = {1, -0.8, -0.5}});
      p.grip(L, {.up = {0, 1, 0}, .fwd = unit({0.12 * k, 0, 1})});
      const auto tap = [&](double n, double o) { return 0.2 * max(0, sin(u * TAU * n + o)); };
      p.fingers(R, 0.62 - tap(8, 0), 0.55 - tap(12, 1), 0.5).fingers(L, 0.72 - tap(6, 1), 0.7, 0.6);
      p.foot(L, {.x = 0.1, .z = 0.02, .yaw = 18});
      p.foot(R, {.x = -0.1, .z = 0.0, .pitch = -8 * beat, .yaw = 20});
    }};
}

/** The clips of odd work. */
void errands(Named<ClipDef>& d) {
  d["ListenChest"] = {.label = "Listen to a chest", .group = "Work", .duration = 6, .loop = true,
    .fn = [] {
      // bent to whoever stands or sits there, the disc put to one side of the breastbone and to the other, the left hand on
      // their shoulder; the head aside, the eyes on nothing: all of it is in the ears
      const Curve over = curve({{0, 0}, {2.3, 0}, {2.45, 0.5}, {2.6, 1}, {5.4, 1}, {5.6, 0.5}, {5.8, 0}, {6, 0}});
      const auto eyes = looks(6, {{0, 0, 0}, {1.2, 12, -8}, {3.4, 0, 0}, {4.2, -10, -10}, {5.6, 0, 0}});
      return [=](Pose& p, double t, double u) {
        const double k = over(t), f = max(pulse(t, 2.2, 2.38, 2.52, 2.7), pulse(t, 5.3, 5.48, 5.7, 5.9)), K = p.size, br = breath(u, 1), big = tall(p);
        stand(p);
        weigh(p, 0.3);
        p.hips(0.012, -0.035 - 0.012 * max(0, big), -0.03, 6 + 3 * big, 0, 0);
        p.spine(10 + 4 * big + 0.5 * br, -2, 0);
        p.head(11, 9, 8);
        p.arm(R, rest({.shrug = 3})).arm(L, rest({.shrug = 4}));
        p.reach(R, {.at = at(R, {lerp(-0.075, 0.055, k), 1.27 + 0.006 * br, CHEST[2] - 0.035 - 0.05 * f}, K), .space = "world", .point = "pinch", .along = unit({0.12, 0.1, 1}), .elbow = {0.9, -1, -0.1}, .roll = 12});
        p.reach(L, {.at = at(L, {0.19, 1.44, CHEST[2] + 0.05}, K), .space = "world", .point = "grip", .along = unit({-0.1, 0.05, 1}), .elbow = {0.9, -0.8, -0.1}, .roll = -86});
        p.fingers(R, 0.55, 0.45, 0.4).fingers(L, 0.22, 0.2, 0.2);
        p.foot(L, {.x = 0.09, .z = 0.09, .yaw = 12});
        p.foot(R, {.x = -0.09, .z = -0.1, .yaw = 24});
        lookWith(p, eyes(u), 0.05, 0);
      };
    }()};

  d["Dowse"] = {.label = "Walk a divining rod", .group = "Act", .duration = 6, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // both arms of the fork in the fists before the belly, the eyes on its point; from foot to foot, slowly, over the ground;
      // and then it dips, the arms go after it and the brows after them
      const double k = dips(u), w = sin(u * TAU), K = p.size, b = breath(u, 2), tremble = k * 0.0025 * sin(u * TAU * 40);
      stand(p);
      weigh(p, 0.55 * w);
      p.hips(0.016 * w, -0.035 - 0.02 * k, -0.02 - 0.014 * k, 2 + 4 * k, 5 * w, 0);
      p.spine(5 + 6 * k + 0.5 * b, 4 * w, 0);
      p.head(12 + 6 * k, 2 * w, 0);
      const double y = 1.03 - 0.035 * k + tremble, z = 0.31 + 0.02 * k, a = 7 * w * DEG;
      for (Hand side : {L, R}) {
        const double s = side == L ? 1 : -1, x = (s * 0.13) / K;
        p.arm(side, rest({.shrug = 2 + 3 * k}));
        p.reach(side, {.at = at(side, {x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)}), .space = "world", .point = "grip", .elbow = {0.6, -0.9, -0.5}});
        p.grip(side, {.up = {0, 1, 0}, .fwd = {sin(a), 0, cos(a)}});
      }
      p.fingers(both, 0.98);
      p.foot(L, {.x = 0.09, .z = 0.1, .pitch = 5 * max(0, -w), .yaw = 12});
      p.foot(R, {.x = -0.09, .z = -0.1, .pitch = 5 * max(0, w), .yaw = 20});
    }};

  d["PickLitter"] = {.label = "Pick up litter", .group = "Work", .duration = PASTIMES.PickLitter.end, .loop = true,
    .fn = [] {
      // the claws put to the ground ahead and shut; what they have is swung over to a bin on the left, at the end of the tube
      // all the way, and let go; and the next one is in sight already
      constexpr double end = PASTIMES.PickLitter.end;
      const Curve lay = curve({{0, 0.55}, {0.6, 0.95}, {1.0, 1}, {1.45, 1}, {2.0, 0.4}, {2.6, 0}, {3.2, 0}, {3.9, 0.3}, {end, 0.55}}), over = curve({{0, 0}, {1.5, 0}, {2.5, 1}, {3.1, 1}, {4.1, 0}, {end, 0}});
      return [=](Pose& p, double t, double u) {
        const double low = clamp(lay(t), 0, 1), o = clamp(over(t), 0, 1), K = p.size, big = tall(p), b = breath(u, 1);
        stand(p);
        weigh(p, -0.35 + 0.9 * o);
        p.hips(0.014 * (2 * o - 1), -0.035 - (0.03 + 0.016 * max(0, big)) * low, -0.02 - 0.03 * low, 4 + 8 * low, 14 * o, 0);
        p.spine(6 + 12 * low + 0.5 * b, 15 * o - 4 * low, 0);
        p.head(12 - 2 * low - 2 * o, 8 * o - 4, 0);
        // metres of the ground, whoever does it: the litter and the bin are where they are and the tube is as long as it is.
        // The claws first, then the fist as high as is easy and as far behind them as the tube is long
        const V3 claws = {lerp(LITTER[0], BIN[0], o), lerp(0.03 + 0.34 * (1 - low), BIN[1] + 0.07, o), lerp(LITTER[2], BIN[2], o)};
        const double high = min(0.92, lerp(0.84, 1.04, o) * K), x = lerp(-0.25, -0.15, o) * K, dx = claws[0] - x, dy = claws[1] - high, dz = sqrt(max(0.04, 0.81 - dx * dx - dy * dy));
        const V3 out = unit({dx, dy, dz}), lift = unit({-out[0] * out[1], 1 - out[1] * out[1], -out[2] * out[1]});
        p.arm(R, rest({.shrug = 2 + 3 * o})).arm(L, rest({.shrug = 2}));
        p.reach(R, {.at = at(R, add(add(claws, out, -0.9), lift, -0.05), K), .space = "world", .point = "grip", .elbow = {0.9, -0.6, -0.7}});
        p.grip(R, {.up = lift, .fwd = out});
        p.reach(L, {.at = at(L, {0.29 + 0.03 * o, 0.88, -0.02 - 0.05 * o}), .space = "world", .point = "grip", .elbow = {0.6, 0, -1}});
        p.fingers(R, 0.95).fingers(L, 0.4);
        p.foot(L, {.x = 0.1, .z = 0.09, .yaw = 16});
        p.foot(R, {.x = -0.09, .z = -0.1, .yaw = 22});
      };
    }()};

  d["BlowLeaves"] = {.label = "Blow leaves", .group = "Work", .duration = 3.6, .loop = true,
    .fn = [](Pose& p, double, double u) {
      // the tube low ahead and from side to side in a long even sweep that comes from the hips, the free arm out a little for the
      // balance; the head goes ahead of it to what still lies there
      const double w = sin(u * TAU), next = sin(u * TAU + 0.6), b = breath(u, 1);
      stand(p);
      weigh(p, 0.5 * w);
      p.hips(0.018 * w, -0.03, -0.012, 2, 9 * w, 0);
      p.spine(4 + 0.5 * b, 9 * w, 0);
      p.head(13, 9 * next - 6 * w, 0);
      const double yaw = (6 + 24 * w) * DEG, dip = 24 * DEG;
      const V3 out = {sin(yaw) * cos(dip), -sin(dip), cos(yaw) * cos(dip)}, lift = {sin(yaw) * sin(dip), cos(dip), cos(yaw) * sin(dip)};
      p.arm(R, rest({.shrug = 3})).arm(L, rest({.shrug = 1 + w}));
      p.reach(R, {.at = at(R, {-0.245 + 0.075 * w, 0.985, 0.17 + 0.05 * w}), .space = "world", .point = "grip", .elbow = {0.6, -0.4, -1}});
      p.grip(R, {.up = lift, .fwd = out});
      p.reach(L, {.at = at(L, {0.34 + 0.02 * w, 0.92, 0.06 - 0.05 * w}), .space = "world", .point = "grip", .elbow = {0.6, 0, -1}});
      p.fingers(R, 0.96).fingers(L, 0.35);
      p.foot(L, {.x = 0.1, .z = 0.06, .yaw = 16});
      p.foot(R, {.x = -0.1, .z = -0.07, .yaw = 22});
    }};
}

}  // namespace

const Named<ClipDef>& PASTIME_CLIPS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    games(d);
    music(d);
    errands(d);
    return d;
  }();
  return all;
}

/** What moves on the things. */
const Named<List<GunWork>>& PASTIME_PARTS() {
  constexpr auto litter = PASTIMES.PickLitter;
  static const Named<List<GunWork>> all{
    {"Blow", {{.prop = "glasspipe", .part = "bubble", .keys = beats(40, 8, [](double u) { return clamp(blown(u * 8), 0, 1); })}}},
    {"Plunge", {{.prop = "detonator", .part = "plunger", .keys = beats(92, 4.6, [](double u) { return clamp(driven(u * 4.6), 0, 1); })}}},
    {"SkipRope", {{.prop = "skippingrope", .part = "rope", .keys = {{0, 0}, {PASTIMES.SkipRope.turn, 1}}}}},
    {"Dowse", {{.prop = "diviningrod", .part = "point", .keys = beats(48, 6, [](double u) { return clamp(dips(u), 0, 1); })}}},
    {"PickLitter", {{.prop = "litterpicker", .part = "claw", .keys = {{0, 0}, {litter.shut - 0.25, 0}, {litter.shut, 1}, {litter.open, 1}, {litter.open + 0.16, 0}, {litter.end, 0}}}}},
    {"FlyKite", {{.prop = "kite", .part = "kite", .keys = beats(36, 6, slip)}}},
    {"PlayBagpipes", {{.prop = "bagpipes", .part = "bag", .keys = beats(32, 4, squeezed)}}},
    {"PlayAccordion", {{.prop = "accordion", .part = "bellows", .keys = beats(40, 4, [](double u) { return clamp(drawn(u), 0, 1); })}}},
  };
  return all;
}

/** What stands where it is done. */
const Named<List<ClipPlace>>& PASTIME_PLACES() {
  static const Named<List<ClipPlace>> all{
    {"Plunge", {{.thing = "ground: the detonator box, its bar to whoever pushes it", .at = BOX, .prop = "detonator"}}},
    {"PickLitter", {{.thing = "ground: a piece of litter, ahead and to the right", .at = LITTER}, {.thing = "the mouth of a bin, or of a sack on a frame, ahead on the left", .at = BIN}}},
    {"ListenChest", {{.thing = "the breast of whoever is listened to, face to face, standing or sat up on a high couch", .at = CHEST}}},
  };
  return all;
}

/** Their moments. */
const Named<List<ClipMark>>& PASTIME_MARKS() {
  static const Named<List<ClipMark>> all{
    {"Plunge", {{0.62, "reach", LeftHand}, {0.62, "reach", RightHand}, {PASTIMES.Plunge.down, "strike", RightHand}, {2.95, "release", LeftHand}, {2.95, "release", RightHand}}},
    {"PickLitter", {{PASTIMES.PickLitter.shut, "take", RightHand}, {PASTIMES.PickLitter.open, "release", RightHand}}},
    {"SkipRope", {{0.2 * PASTIMES.SkipRope.turn, "step", LeftFoot}, {0.2 * PASTIMES.SkipRope.turn, "step", RightFoot}}},
  };
  return all;
}

}  // namespace fx::anim
