#include "social.h"
#include "../core/math.h"
#include "../props/craft.h"
#include "chores.h"
#include "living.h"
#include "story.h"
#include "weight.h"

namespace fx::anim {

/**
 * People being people: more gestures between two characters, more states of
 * mind, the everyday things done with the hands, and tool work for the games
 * that are about chopping, mining, digging and fishing.
 */

namespace {

/** One knee down, as in Kneel, for work done at ground level. */
void kneelFeet(Pose& p) {
  p.foot(L, {.x = 0.02, .z = 0.47, .yaw = 6});
  p.foot(R, {.x = -0.02, .z = -0.65, .pitch = 75, .yaw = 4});
}

}  // namespace

void alive(Pose& p, double t, double k, double onto) {
  const double b = sin(t * TAU * 0.4) * k;
  weigh(p, onto * k);
  p.hipsOffset.y -= 0.003 * b;
  p.q[Chest].multiply(rx(-1.3 * b));
  p.q[Head].multiply(rx(0.9 * b));
  p.q[LeftShoulder].multiply(rz(1.4 * b));
  p.q[RightShoulder].multiply(rz(-1.4 * b));
}

const Named<ClipDef>& SOCIAL() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    // ---- between two people --------------------------------------------------------

    d["ThumbsUp"] = {.label = "Thumbs up", .group = "Talk", .duration = 2, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.3, 1.08}, {0.42, 1}, {1.4, 1}, {1.88, 0}, {2, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          // the look and the lean first, the arm a moment after, and the fist bobs once as it stops
          const double body = clamp(k(t + 0.05), 0, 1);
          const double v = k(t - 0.04);
          const double c = clamp(v, 0, 1);
          const double bob = settle(t - 0.36) * c;
          p.hips(0, -0.03, -0.012 * body, 0, 3 * body, 0);
          p.spine(-2 * body, 6 * body, 0);
          p.head(-3 * body + 3 * bob, -4 * body, 4 * body);
          p.arm(L, rest({.swing = REST.swing - 5 * body}));
          p.arm(R, rest({.shrug = 4 * c}));
          p.reach(R, {.at = {0.17, 0.06 + 0.3 * (v - c) + 0.03 * bob, 0.36}, .elbow = {0.5, -1, -0.1}, .mix = c});
          p.fingers(R, lerp(0.45, 1, c), {}, lerp(0.45, 0, c));
          alive(p, t, body, 0.4);
        };
      }()};

    d["Beckon"] = {.label = "Beckon", .group = "Talk", .duration = 2.2, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.35, 1}, {1.7, 1}, {2.1, 0}, {2.2, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double body = clamp(k(t + 0.06), 0, 1);
          const double c = clamp(k(t - 0.04), 0, 1);
          // palm up, and the fingers and forearm curl back towards the body: come here. The head and the chest go with each pull
          const double wag = max(0, sin((t - 0.4) * TAU * 2.2)) * pulse(t, 0.4, 0.55, 1.55, 1.7);
          const double pull = max(0, sin((t - 0.46) * TAU * 2.2)) * pulse(t, 0.4, 0.55, 1.55, 1.7);
          p.hips(0, -0.03, 0.012 * body, 2 * body, 3 * body, 0);
          p.spine(2 * body - 2 * pull, 6 * body, 0);
          p.head(-4 * body - 4 * pull, -4 * body, -3 * body);
          p.arm(L, rest({.swing = REST.swing - 4 * body}));
          p.arm(R, rest({.shrug = 3 * c + 2 * wag, .wrist = V3{(20 + 25 * wag) * c, 0, 0}}));
          p.reach(R, {.at = {0.12, 0.04 * wag, 0.42 - 0.07 * wag}, .elbow = {0.4, -1, 0}, .roll = 85, .mix = c});
          p.fingers(R, lerp(0.45, 0.15 + 0.6 * wag, c));
          alive(p, t, body, -0.35);
        };
      }()};

    d["Halt"] = {.label = "Stop", .group = "Talk", .duration = 1.8, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.22, 1.1}, {0.34, 1}, {1.3, 1}, {1.7, 0}, {1.8, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double v = k(t);
          const double c = clamp(v, 0, 1);
          const double jar = settle(t - 0.24, 3, 7) * c;
          // a flat hand thrown up at arm's length, the weight going back behind it onto bent knees; the other arm comes out for balance
          p.hips(0, -0.03 - 0.015 * c, -0.03 * c, -3 * c, -3 * c, 0);
          p.spine(-4 * v, -3 * c, 0);
          p.head(2 * c - 3 * jar, 3 * c, 0);
          p.arm(L, mixArm(REST, {.raise = -58, .swing = -14, .twist = -8, .elbow = 44}, clamp(k(t - 0.06), 0, 1)));
          p.arm(R, rest({.shrug = 6 * c, .wrist = V3{-64 * c, 0, 0}}));
          p.reach(R, {.at = {0.12, 0.16, 0.5 + 0.03 * jar}, .space = "body", .elbow = {0.5, -1, 0}, .roll = -85, .mix = clamp(v * 1.3, 0, 1)});
          p.fingers(R, lerp(0.45, 0, c)).fingers(L, lerp(0.45, 0.2, c));
          alive(p, t, c, 0.25);
        };
      }()};

    d["Argue"] = {.label = "Argue", .group = "Talk", .duration = 3.6, .loop = true,
      .fn = [] {
        // three beats: a finger jabbed at the other, twice; both hands thrown wide; the edge of a hand brought down on the other palm, twice
        const Curve jab = curve({{0, 0.15}, {0.07, 1}, {0.15, 0.4}, {0.22, 1.05}, {0.32, 0.55}, {0.42, 0}, {0.9, 0}}, true);
        const Curve wide = curve({{0, 0}, {0.36, 0}, {0.47, 1.08}, {0.52, 1}, {0.64, 1}, {0.76, 0}}, true);
        const Curve chop = curve({{0, 0}, {0.7, 0}, {0.79, 1}, {0.84, 0.35}, {0.9, 1}, {0.97, 0.3}}, true);
        const Curve flat = curve({{0, 0}, {0.68, 0}, {0.76, 1}, {0.93, 1}}, true);  // the hands held out for it
        const V3 HIP{0.21, -0.24, 0};  // a fist on the hip while the other hand does the talking
        const V3 OUT{0.4, -0.04, 0.2};
        struct Part { V3 at; double k; };
        const auto to = [](V3 at, const List<Part>& parts) {
          for (const Part& b : parts) at = mix3(at, b.at, clamp(b.k, 0, 1));
          return at;
        };
        return [=](Pose& p, double, double u) {
          const double j = jab(u);
          const double w = clamp(wide(u), 0, 1);
          const double c = chop(u);
          const double f = flat(u);
          const double open = clamp(w + f, 0, 1);
          const double shake = sin(u * TAU * 4) * (1 - clamp(j, 0, 1));
          // leaning in at the other with the weight on the front foot; back on the heels for the open hands
          p.hips(0.01, -0.05 - 0.01 * j, 0.03 + 0.02 * j - 0.04 * w, 7 + 4 * j - 7 * w, 5 * j, 0);
          p.spine(8 + 5 * j - 9 * w + 4 * c, 7 * j, 0);
          p.head(-3 + 5 * j - 4 * w + 6 * c, 6 * shake, 5 * w);
          p.arm(R, rest({.shrug = 4 + 4 * j + 12 * w, .wrist = V3{-20 * w, 0, 0}}));
          p.reach(R, {.at = to({0.15, 0, 0.3}, {{{0.1, 0.1, 0.42 + 0.14 * j}, j}, {OUT, w}, {{0.06, 0.16 - 0.24 * c, 0.33}, f}}), .space = "body", .elbow = {0.5, -1, -0.2}, .roll = 85 * w + 10 * f});
          p.arm(L, rest({.shrug = 3 + 12 * w, .wrist = V3{30 - 50 * open, 0, 0}}));
          p.reach(L, {.at = to(HIP, {{OUT, w}, {{0.04, -0.1, 0.32}, f}}), .space = "body", .elbow = to({1, -0.2, -0.7}, {{{0.5, -1, -0.3}, open}}), .roll = 85 * open});
          p.fingers(R, lerp(lerp(0.5, 1, clamp(j, 0, 1)), 0.05, open), lerp(lerp(0.25, 0, clamp(j, 0, 1)), 0.05, open));
          p.fingers(L, lerp(0.7, 0.05, open));
          p.foot(L, {.x = 0.1, .z = 0.12, .yaw = 10});
          p.foot(R, {.x = -0.1, .z = -0.08, .yaw = 26});
        };
      }()};

    d["Handshake"] = {.label = "Handshake", .group = "Talk", .duration = 2.4, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.5, 1}, {1.8, 1}, {2.3, 0}, {2.4, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double body = clamp(k(t + 0.08), 0, 1);
          const double c = clamp(k(t), 0, 1);
          const double on = pulse(t, 0.6, 0.7, 1.5, 1.7);
          const double shake = sin((t - 0.6) * TAU * 2.5) * on;
          // the shake goes up the arm into the shoulder, and the head nods along a moment behind it
          const double after = sin((t - 0.68) * TAU * 2.5) * on;
          p.hips(0, -0.03, 0.04 * body, 5 * body, 3 * body, 0);
          p.spine(5 * body, 5 * body, 0);
          p.head(-3 * body + 2 * after, -4 * body, 3 * body);
          p.arm(L, rest({.swing = REST.swing - 6 * body}));
          p.arm(R, rest({.shrug = 3 * c + 2 * shake}));
          p.reach(R, {.at = {0.04, -0.14 + 0.035 * shake, 0.48}, .elbow = {0.5, -1, 0}, .mix = c});
          p.fingers(R, lerp(0.45, 0.55, c), {}, lerp(0.45, 0.2, c));
          p.foot(L, {.x = 0.06, .z = 0.06, .yaw = 16});
          p.foot(R, {.x = -0.06, .z = -0.04, .yaw = 14});
          alive(p, t, body, 0.3);
        };
      }()};

    d["HighFive"] = {.label = "High five", .group = "Talk", .duration = 1.5, .loop = false,
      .fn = [] {
        const Curve up = curve({{0, 0}, {0.35, 1}, {1.0, 1}, {1.42, 0}, {1.5, 0}});
        // the hand drawn back a little before it is thrown at the other one
        const Curve hit = curve({{0, 0}, {0.34, 0}, {0.45, -0.25}, {0.58, 1.1}, {0.7, 0.8}, {1.0, 0.7}, {1.42, 0}, {1.5, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double c = clamp(up(t), 0, 1);
          const double h = hit(t);
          const double body = hit(t + 0.04);
          const double sting = settle(t - 0.58, 3, 7);
          p.hips(0, -0.03 + 0.02 * body, 0.03 * body, 0, 8 * body, 0);
          p.spine(-4 * c + 6 * body, 10 * body, 0);
          p.head(-6 * c, -5 * clamp(body, 0, 1), 0);
          // the other arm goes back as this one goes forward
          p.arm(L, rest({.swing = REST.swing - 16 * clamp(body, -0.3, 1), .elbow = REST.elbow + 10 * c}));
          p.arm(R, rest({.shrug = 10 * c, .wrist = V3{-30 * c - 10 * sting, 0, 0}}));
          p.reach(R, {.at = {0.2, 0.42, 0.14 + 0.3 * h - 0.04 * sting}, .space = "body", .elbow = {1, -0.6, 0}, .roll = -80, .mix = c});
          p.fingers(R, lerp(0.45, 0, c));
          alive(p, t, c, 0.4);
        };
      }()};

    d["Phone"] = {.label = "Phone call", .group = "Talk", .duration = 4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        const double s = sin(a);
        const double g = max(0, sin(2 * a));
        // a hand to the ear, the free one doing the talking
        const double br = sin(2 * a + 0.8);
        p.hips(0.03 + 0.008 * s, -0.03 - 0.003 * br, 0, 0, -5 + 2 * s, 3 + s);
        p.spine(-2 - 1.2 * br, 6 + 4 * s, 2 - s);
        p.head(2 + 2 * sin(3 * a) + 0.8 * br, 8 * sin(a - 0.3), -9);
        p.arm(R, rest({.shrug = 5 + 1.2 * br, .wrist = V3{15, 0, 0}}));
        p.reach(R, {.at = {0.112, -0.035, 0.045}, .space = "head", .point = "grip", .along = {0, -0.53, -0.85}, .elbow = {0.5, -1, 0.3}});
        p.arm(L, {.raise = -64, .swing = 8 + 10 * g, .twist = 20 * g, .elbow = 50 + 25 * g});
        // the phone lies along the fingers, its screen to the cheek and its foot towards the mouth: the hand open round its back
        p.fingers(R, 0.32, 0.25, 0.3).fingers(L, 0.3);
        p.grip(R, {.up = {0, -0.53, -0.85}, .fwd = {0, 0.85, -0.53}});
        p.foot(L, {.x = 0.09, .z = 0.04, .yaw = 24});
        p.foot(R, {.x = -0.05, .z = -0.02, .yaw = 14});
      }};

    // ---- states of mind ------------------------------------------------------------

    d["Cry"] = {.label = "Cry", .group = "Feel", .duration = 4.5, .loop = true,
      .fn = [] {
        // the face in the hands: sobs that come in bunches, each a jerk up through the shoulders and a slower fall, a breath
        // caught between them, and one that goes right down to the knees
        const auto sob = [](double t) {
          constexpr double SOBS[] = {0.2, 0.62, 1.0, 1.75, 2.12, 2.46, 2.8, 3.7};
          double n = 0;
          int i = 0;
          for (double s : SOBS) n += (0.7 + 0.3 * sin(i++ * 2.4)) * pulse(t, s, s + 0.07, s + 0.09, s + 0.36);
          return n;
        };
        const Curve deep = curve({{0, 0.2}, {1.6, 0.1}, {2.7, 1}, {3.2, 0.9}, {4.1, 0}, {4.5, 0.2}}, true);
        const auto sway = shifts(4.5, {{1.4, 0.4}, {3.6, -0.3}});
        return [=](Pose& p, double t, double u) {
          const double k = sob(t), after = sob(t - 0.05), d = deep(u);
          const Shift s = sway(u);
          p.hips(0, -0.06 - 0.05 * d - 0.008 * after, -0.02 - 0.03 * d, 8 + 5 * d, 0, 0);
          p.spine(25 + 10 * d - 5 * k, 3 * s.k, 0);
          p.head(33 + 4 * d + 5 * after, 0, 3 * s.k);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 8 + 11 * k, .wrist = V3{-10, 0, 0}}));
            p.reach(side, {.at = {0.045, 0.02, 0.16}, .space = "head", .elbow = {0.25, -1, 0.3}, .roll = 80});
          }
          p.fingers(both, 0.15);
          p.foot(L, {.x = 0.02, .z = 0.0, .yaw = 4});
          p.foot(R, {.x = -0.02, .z = -0.01, .yaw = 2});
          shiftWith(p, s);
        };
      }()};

    d["GlovesOff"] = {.label = "Gloves off", .group = "Act", .duration = 4.8, .loop = false,
      .fn = [] {
        // a glove taken off as by one who has all night: the hand is held up flat before the chest, its fingers across
        // it; the other pinches a fingertip at a time and tugs it loose, then has the glove by its fingertips and draws
        // it off along the fingers in one long pull while its hand is drawn back out of it; the other comes off in one,
        // and the hands go down
        const Curve up = curve({{0, 0}, {0.5, 1.04}, {0.62, 1}, {3.7, 1}, {4.8, 0}});
        const auto tug = [](double t) { return pulse(t, 0.62, 0.72, 0.76, 0.86) + pulse(t, 0.96, 1.06, 1.1, 1.2) + pulse(t, 1.3, 1.4, 1.44, 1.54); };
        const Curve finger = curve({{0, -1}, {0.86, -1}, {0.98, 0}, {1.2, 0}, {1.32, 1}, {4.8, 1}});
        const Curve first = curve({{0, 0}, {1.62, 0}, {2.05, 1.05}, {2.2, 1}, {4.8, 1}});
        const Curve over = curve({{0, 0}, {2.25, 0}, {2.7, 1}, {4.8, 1}});
        const Curve second = curve({{0, 0}, {2.86, 0}, {3.3, 1.05}, {3.46, 1}, {4.8, 1}});
        // the wrist of the hand that is being bared; the way its fingers run from there and the way they lie side by side
        // (x to its own side); how far off its fingertips are; and how far the glove is drawn, and the hand out of it
        const V3 HELD{0.03, 0.03, 0.28}, ALONG{-0.85, 0, 0.52}, ACROSS{0.52, 0, 0.85};
        const double TIPS = 0.19, DRAWN = 0.2, BACK = 0.07;
        const auto off = [=](double by, double side = 0, const V3& out = {0, 0, 0}) -> V3 { return {HELD[0] + ALONG[0] * by + ACROSS[0] * side + out[0], HELD[1] + out[1], HELD[2] + ALONG[2] * by + ACROSS[2] * side + out[2]}; };
        // (the same place for the other arm, whose own side is the other way)
        const auto theirs = [](const V3& v) -> V3 { return {-v[0], v[1], v[2]}; };
        return [=](Pose& p, double t) {
          stand(p);
          const double c = clamp(up(t), 0, 1), f = finger(t), g = tug(t), a = first(t), o = clamp(over(t), 0, 1), b = second(t);
          p.hips(0, -0.03, 0, 1.5 * c, 0, 0);
          p.spine(4 * c, 3 * (a - b) * c, 0);
          p.head(17 * c - 9 * pulse(t, 2.1, 2.4, 2.75, 3.0) - 6 * clamp(b, 0, 1) * c, (5 - 10 * o) * c, 0);
          p.arm(L, rest({.shrug = 4 * c, .wrist = V3{-6 * c, 0, 0}})).arm(R, rest({.shrug = 4 * c, .wrist = V3{-6 * c, 0, 0}}));
          // first the left is bared by the right, then they change over: the hand that is held gives a little to each tug
          // and is drawn back as its glove goes; the one that does it is at a fingertip, and then away along the fingers
          const V3 held = off(0.012 * g - BACK * clamp(a, 0, 1)), does = theirs(off(TIPS + 0.03 * g + DRAWN * a, 0.02 * f, {0, 0.015 * a, 0}));
          const V3 held2 = off(-BACK * clamp(b, 0, 1)), does2 = theirs(off(TIPS + DRAWN * b, 0, {0, 0.015 * b, 0}));
          const auto pinch = [&](const V3& at) { return Reach{.at = at, .point = "pinch", .elbow = {0.8, -0.7, -0.1}, .roll = -35, .mix = c}; };
          const auto flat = [&](const V3& at) { return Reach{.at = at, .elbow = {0.9, -0.6, 0}, .roll = -62, .mix = c}; };
          if (o < 0.5) p.reach(L, flat(held)).reach(R, pinch(does));
          else p.reach(L, pinch(does2)).reach(R, flat(held2));
          // the fingers that pinch are shut on the glove, and those of the bared hand come out of it spread
          const auto doing = [&](Hand side, double w) { p.fingers(side, lerp(0.45, 0.55, w), lerp(0.45, 0.5, w), lerp(0.3, 0.42, w)).hand(side, 0.9 * w); };
          const auto bared = [&](Hand side, double w, double out) { p.fingers(side, lerp(0.45, 0.1 + 0.22 * out, w)); };
          if (o < 0.5) doing(R, c * (1 - 2 * o)), bared(L, c * (1 - 2 * o), clamp(a, 0, 1));
          else doing(L, c * (2 * o - 1)), bared(R, c * (2 * o - 1), clamp(b, 0, 1));
        };
      }()};

    d["Facepalm"] = {.label = "Facepalm", .group = "Feel", .duration = 2.4, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.4, 1.05}, {0.55, 1}, {1.7, 1}, {2.3, 0}, {2.4, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          // the head drops to meet the hand, and the shoulders sag once it is there
          const double body = clamp(k(t + 0.08), 0, 1);
          const double c = clamp(k(t), 0, 1);
          const double sag = smoothstep(0.42, 0.9, t) * c;
          const double shake = sin((t - 0.7) * TAU * 1.6) * pulse(t, 0.7, 0.9, 1.5, 1.7);
          p.hips(0, -0.03 - 0.015 * sag, -0.01 * body, 0, 0, 0);
          p.spine(8 * body + 4 * sag, 3 * shake, 0);
          p.head(22 * body, 7 * shake, 0);
          p.arm(L, rest({.shrug = -4 * sag}));
          p.arm(R, rest({.shrug = 5 * c - 3 * sag, .wrist = V3{-15 * c, 0, 0}}));
          p.reach(R, {.at = {0.02, 0.04, 0.165 + max(p.beforeEye(L), p.beforeEye(R)) / p.size}, .space = "head", .elbow = {0.5, -1, 0.4}, .roll = 80, .mix = c});  // the palm on the glasses of one who wears them
          p.fingers(R, lerp(0.45, 0.1, c));
          alive(p, t, body, -0.35);
        };
      }()};

    d["Yawn"] = {.label = "Yawn", .group = "Feel", .duration = 3, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.7, 1}, {1.9, 1.05}, {2.88, 0}, {3, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double v = k(t);
          const double c = clamp(v, 0, 1);
          // the stretch comes after the breath: the arm goes out late, shakes a little at its longest, and is the last thing home
          const double out = k(t - 0.12);
          const double strain = sin(t * TAU * 5) * pulse(t, 1.3, 1.6, 1.9, 2.1);
          // head back, a hand to the mouth, the other arm stretched out with a fist on the end
          p.hips(0, -0.03 + 0.02 * c, 0.01 * c, -3 * c, 0, 0);
          p.spine(-12 * v, 0, 4 * c);
          p.head(-16 * k(t + 0.08), 0, 0);
          p.arm(R, rest({.shrug = 4 * c, .wrist = V3{-10 * c, 0, 0}}));
          p.reach(R, {.at = {0.03, -0.02, 0.17}, .space = "head", .elbow = {0.6, -1, 0.3}, .roll = 80, .mix = c});
          p.arm(L, mixArm(REST, {.raise = 30 + 1.5 * strain, .fwd = -10, .twist = 40, .elbow = 30, .shrug = 10}, out));
          p.fingers(R, lerp(0.45, 0.2, c)).fingers(L, lerp(0.45, 0.95, clamp(out, 0, 1)));
          alive(p, t, c, -0.3);
        };
      }()};

    d["Scared"] = {.label = "Scared", .group = "Feel", .duration = 4, .loop = true,
      .fn = [] {
        // shrunk down behind raised arms, knees together, shaking; a look over them on one side, and a flinch back down
        const Curve peek = curve({{0, 0}, {0.24, 0}, {0.36, 1}, {0.5, 1}, {0.545, -0.55}, {0.66, -0.3}, {0.9, 0}, {1, 0}});
        return [=](Pose& p, double, double u) {
          const double k = peek(u), up = clamp(k, 0, 1), down = clamp(-k, 0, 1), shake = 0.7 + 0.3 * sin(u * TAU * 3) - 0.4 * up + 0.8 * down, tr = shake * sin(u * TAU * 29), b = breath(u, 4);
          p.hips(0.004 * tr, -0.3 + 0.045 * up - 0.08 * down, -0.12 - 0.05 * down, 14, -8 + 6 * up - 8 * down, 0);
          p.spine(24 + tr - 9 * up + 9 * down - 1.5 * b, -6 + 8 * up - 9 * down, 0);
          p.head(20 - 13 * up + 6 * down, 10 + 14 * up - 6 * down, 0);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 16 + tr - 4 * up}));
            p.reach(side, {.at = {0.1 + 0.025 * up - 0.02 * down, 0.16 + 0.004 * tr - 0.05 * up + 0.02 * down, 0.17 + 0.02 * up}, .space = "head", .elbow = {0.4, -0.6, 1}, .roll = 60});
          }
          p.fingers(both, 0.4);
          p.foot(L, {.x = 0.0, .z = 0.05, .yaw = -4});
          p.foot(R, {.x = -0.02, .z = -0.12, .pitch = 26, .yaw = 0});
        };
      }()};

    d["Shiver"] = {.label = "Shiver", .group = "Feel", .duration = 4.8, .loop = true,
      .fn = [] {
        // hugging the arms, shoulders up round the ears, teeth chattering: it comes in fits, and the weight goes from foot to foot to be moving at all
        const Curve fit = curve({{0, 0.5}, {0.1, 1}, {0.24, 0.8}, {0.36, 0.25}, {0.5, 0.3}, {0.58, 1.2}, {0.7, 0.9}, {0.84, 0.3}, {1, 0.5}}, true);
        const auto foot = shifts(4.8, {{0.4, 0.8}, {1.6, -0.8}, {2.7, 0.7}, {3.8, -0.7}});
        return [=](Pose& p, double, double u) {
          const double k = fit(u), tr = k * sin(u * TAU * 48);
          const Shift w = foot(u);
          const double rub = 0.018 * sin(u * TAU * 7) * (1 - 0.5 * k);
          p.hips(0.003 * tr, -0.08 - 0.02 * k, 0, 6 + 2 * k, 0, 0);
          p.spine(14 + 0.8 * tr + 5 * k, -3 * w.k, 0);
          p.head(10 + 3 * k, 2 * tr - 3 * w.k, 0);
          p.arm(L, rest({.shrug = 12 + 5 * k + tr}));
          p.arm(R, rest({.shrug = 12 + 5 * k + tr}));
          // each hand on the other arm, not past it, and rubbing it
          p.reach(L, {.at = {-0.1, 0.04 + rub, 0.22}, .elbow = {0.4, -1, 0.4}});
          p.reach(R, {.at = {-0.1, -0.05 - rub, 0.18}, .elbow = {0.4, -1, 0.4}});
          p.fingers(both, 0.5);
          p.foot(L, {.x = 0.01, .z = 0.01, .yaw = 2});
          p.foot(R, {.x = -0.02, .z = -0.01, .yaw = 0});
          shiftWith(p, {.k = w.k, .dip = 1.4 * w.dip});
        };
      }()};

    d["Tired"] = {.label = "Out of breath", .group = "Feel", .duration = 2.4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double br = sin(u * TAU * 2);
        const double after = sin(u * TAU * 2 - 0.7);
        // bent double, hands on the knees, the back heaving; the head hangs and comes up after the back does
        p.hips(0.006 * sin(u * TAU), -0.2 - 0.01 * br, -0.16, 42 + 2 * br, 0, 0);
        p.spine(24 + 5 * br, 0, 1.5 * sin(u * TAU));
        p.head(12 - 5 * after, 0, 0);
        for (Hand side : {L, R}) {
          p.arm(side, rest({.shrug = 8 + 4 * br, .wrist = V3{-40, 0, 0}}));
          p.reach(side, {.at = {0.17, 0.55, 0.12}, .space = "world", .elbow = {1, -0.2, -0.3}, .roll = -70});
        }
        p.fingers(both, 0.3);
        p.foot(L, {.x = 0.1, .z = 0.02, .yaw = 16});
        p.foot(R, {.x = -0.1, .z = 0.0, .yaw = 16});
      }};

    d["Flex"] = {.label = "Flex", .group = "Feel", .duration = 2.6, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.5, 1.06}, {0.7, 1}, {1.9, 1}, {2.5, 0}, {2.6, 0}});
        const ArmPose UP{.raise = 4, .fwd = 4, .twist = 96, .elbow = 118, .shrug = 8};
        return [=](Pose& p, double t) {
          stand(p);
          const double v = k(t);
          const double c = clamp(v, 0, 1);
          const double squeeze = sin((t - 0.7) * TAU * 1.5) * pulse(t, 0.7, 0.9, 1.7, 1.9);
          // both arms up and bent hard, chest thrown out, turning to show each side: the weight goes onto that foot and that arm is squeezed harder
          p.hips(0, -0.03 - 0.05 * c, 0, -2 * c, 3 * squeeze, 0);
          p.spine(-8 * v, 8 * squeeze, 0);
          p.head(-6 * c, -6 * squeeze, 0);
          const double left = max(0, -squeeze), right = max(0, squeeze);
          // one arm is up a moment before the other
          p.arm(L, mixArm(REST, armWith(UP, {.elbow = 116 + 12 * left, .shrug = 8 + 4 * left}), k(t - 0.05)));
          p.arm(R, mixArm(REST, armWith(UP, {.raise = 7, .elbow = 120 + 12 * right, .shrug = 8 + 4 * right}), v));
          p.fingers(both, lerp(0.45, 1, c));
          alive(p, t, c, -0.5 * squeeze);
        };
      }()};

    d["Taunt"] = {.label = "Taunt", .group = "Feel", .duration = 2.2, .loop = false,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.35, 1.08}, {0.5, 1}, {1.6, 1}, {2.1, 0}, {2.2, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double v = k(t);
          const double c = clamp(v, 0, 1);
          const double on = pulse(t, 0.5, 0.6, 1.45, 1.6);
          // arms spread wide and low, chin up, fingers flicking: come on then. The weight sits back on one leg and the chin jerks with the hands
          p.hips(0, -0.03 - 0.04 * c, 0.04 * c, -6 * c, -4 * c, 0);
          p.spine(-10 * v, -3 * c, 0);
          p.head(-12 * v - 3 * max(0, sin((t - 0.56) * TAU * 2.5)) * on, 4 * c, -4 * c);
          for (Hand side : {L, R}) {
            // not in step: the left hand flicks a little after the right, and hangs lower
            const double l = side == L ? 1 : 0;
            const double wag = max(0, sin((t - 0.5 - 0.07 * l) * TAU * 2.5)) * on;
            p.arm(side, rest({.shrug = 3 * c, .wrist = V3{20 * wag * c, 0, 0}}));
            p.reach(side, {.at = {0.42 - 0.03 * l, -0.2 - 0.03 * l + 0.03 * wag, 0.2}, .elbow = {0.3, -1, -0.5}, .roll = 85, .mix = clamp(k(t - 0.04 * l), 0, 1)});
            p.fingers(side, lerp(0.45, 0.1 + 0.5 * wag, c));
          }
          alive(p, t, c, -0.45);
        };
      }()};

    d["Defeat"] = {.label = "Defeat", .group = "Feel", .duration = 2.8, .loop = false, .holds = true,
      .fn = [] {
        const Curve k = curve({{0, 0}, {0.3, 0.08}, {0.85, 1.03}, {1.05, 1}, {2.8, 1}});
        const ArmPose LIMP{.raise = -82, .swing = 6, .twist = -14, .elbow = 6, .shrug = -8};
        return [=](Pose& p, double t) {
          const double c = clamp(k(t), 0, 1.03);
          const double slump = smoothstep(0.9, 2.2, t);
          // the knees land and the body rocks on over them once; the arms swing on like ropes, one after the other
          const double rock = settle(t - 0.85, 1.3, 3.2);
          // the legs go, down onto both knees where it stands, and everything hangs
          p.hips(0, lerp(-0.03, -0.515, c) - 0.1 * slump, 0.63 * c - 0.06 * slump, 4 * c + 8 * slump + 5 * rock, 0, 1.5 * rock);
          p.spine(6 * c + 26 * slump + 6 * rock, 0, -2 * slump);
          p.head(8 * c + 30 * smoothstep(1.0, 2.4, t) + 6 * settle(t - 0.93, 1.3, 3.2), 0, 4 * slump);
          p.arm(L, armWith(mixArm(REST, LIMP, clamp(k(t - 0.05), 0, 1.03)), {.swing = lerp(REST.swing, 6, c) + 16 * settle(t - 0.98, 1.2, 2.6)}));
          p.arm(R, armWith(mixArm(REST, LIMP, c), {.swing = lerp(REST.swing, 6, c) + 14 * settle(t - 0.92, 1.3, 2.8)}));
          p.fingers(both, 0.35);
          const double q = clamp(c, 0, 1);
          p.foot(L, {.x = lerp(0.06, 0.08, q), .z = 0.02, .pitch = 75 * q, .yaw = lerp(18, 8, q)});
          p.foot(R, {.x = lerp(-0.06, -0.08, q), .z = -0.02, .pitch = 75 * q, .yaw = lerp(14, 8, q)});
        };
      }()};

    // ---- everyday things -----------------------------------------------------------

    d["Eat"] = {.label = "Eat", .group = "Act", .duration = 2.4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        // a bowl held at the chest, a hand from it to the mouth, and chewing in between
        const double bite = pulse(u, 0.08, 0.3, 0.4, 0.6);
        const double chew = sin(a * 6) * (1 - bite);
        p.hips(0, -0.03, 0, 0, 0, 0);
        p.spine(4 + 5 * bite, 0, 0);
        p.head(10 - 3 * bite + 1.5 * chew, 0, 0);
        p.arm(L, rest({.wrist = V3{10, 0, 0}}));
        p.reach(L, {.at = {0.07, -0.14, 0.27}, .elbow = {0.6, -1, -0.2}, .roll = 80});
        p.arm(R, rest({.wrist = V3{20 * bite, 0, 0}}));
        p.reach(R, {.at = {0.0, -0.09, 0.3}, .elbow = {0.7, -1, 0}, .roll = -40});
        // what the fist holds reaches 20 cm past the thumb: that end goes to the mouth, the fist stays off to the side of the chin
        p.reachOver(R, {.at = {0.15, -0.07, 0.1}, .space = "mouth", .point = "grip", .elbow = {0.7, -1, 0}, .mix = bite});
        p.fingers(L, 0.3).fingers(R, 0.7);
        p.grip(L, {.up = {0, 1, 0}, .fwd = {0, 0, 1}});  // the bowl kept level
        p.grip(R, {.up = {0.75, 0.35, -0.5}, .fwd = {0, 0.5, 1}, .lead = "up", .mix = bite});
        p.foot(L, {.x = 0.07, .z = 0.02, .yaw = 18});
        p.foot(R, {.x = -0.07, .z = -0.02, .yaw = 14});
      }};

    d["Read"] = {.label = "Read", .group = "Act", .duration = 5, .loop = true,
      .fn = [] {
        // an open book before the chest, tipped to the eyes: where the tops of its pages, their faces and its right edge go as
        // the reader has them (the left grip's +Y, +Z and +X), and the middle of its spine from the chest
        const V3 U{-0.1, 0.66, 0.74};
        const V3 F{0.07, 0.75, -0.66};
        const V3 X{-0.99, 0, -0.14};
        const V3 MID{-0.01, 0, 0.27};
        return [=](Pose& p, double, double u) {
          const double a = u * TAU;
          const double b = sin(a * 2);
          /** A place on the book, which has its own size: `x` to its right and `y` up it from the middle of the spine, `z` off the pages. */
          const auto on = [&](double x, double y, double z) -> V3 { return {MID[0] + (X[0] * x + U[0] * y + F[0] * z) / p.size, MID[1] + (X[1] * x + U[1] * y + F[1] * z) / p.size, MID[2] + (X[2] * x + U[2] * y + F[2] * z) / p.size}; };
          // the right hand lets go of its side, takes the top corner of the page, carries it over and comes back under the book
          const double off = pulse(u, 0.68, 0.73, 0.86, 0.92);
          const double over = smoothstep(0.74, 0.84, u);
          // a book lying open on the left hand, the right under its other half: eyes going down the page, a page turned once a loop
          p.hips(0.02 + 0.01 * sin(a), -0.03, 0, 0, 0, 2 + sin(a));
          p.spine(6 - b, 0, -sin(a));
          p.head(24 + 4 * sin(a * 3), 5 * sin(a * 6), 0);
          // (its spine lies on the left palm, 1.8 cm under the grip point and 3 cm below the middle; the right palm is under the
          // other half, which leans up from the spine. Wrists and forearms are turned until both palms face as the pages do)
          p.arm(L, rest({.shrug = 3, .wrist = V3{35, 0, 0}}));
          p.reach(L, {.at = at(L, on(0, -0.03, 0.002)), .space = "body", .point = "grip", .elbow = {0.7, -1, -0.1}, .roll = 72});
          p.grip(L, {.up = U, .fwd = F});
          const V3 page = mix3(on(0.115, 0.085, 0.035), on(-0.03, 0.06, 0.07), over);
          p.arm(R, rest({.shrug = 3 + 3 * off, .wrist = mix3({35, 0, 0}, {20, 0, 0}, off)}));
          p.reach(R, {.at = at(R, mix3(on(0.1, -0.045, 0.016), page, off)), .space = "body", .point = "grip", .elbow = {0.7, -1, -0.1}, .roll = lerp(72, 30, off)});
          // (the hands under the book lie flat along its back, the left thumb laid back with them: curled at all, the fingertips
          // come up through the pages, and so does a thumb left where it rests)
          p.fingers(L, 0, {}, -0.8).fingers(R, 0.45 * off, {}, 0.15 + 0.45 * off);
          p.foot(L, {.x = 0.09, .z = 0.04, .yaw = 22});
          p.foot(R, {.x = -0.05, .z = -0.02, .yaw = 12});
        };
      }()};

    d["ReadMap"] = {.label = "Read a map", .group = "Act", .duration = 6, .loop = true,
      .fn = [] {
        // (the map lies open on the hands as the book of `Read` does)
        const V3 U{-0.1, 0.66, 0.74}, F{0.07, 0.75, -0.66}, X{-0.99, 0, -0.14}, MID{-0.01, 0, 0.27};
        return [=](Pose& p, double, double u) {
          const double a = u * TAU;
          const auto on = [&](double x, double y, double z) -> V3 { return {MID[0] + (X[0] * x + U[0] * y + F[0] * z) / p.size, MID[1] + (X[1] * x + U[1] * y + F[1] * z) / p.size, MID[2] + (X[2] * x + U[2] * y + F[2] * z) / p.size}; };
          // the eyes on the map; up and to the left for a landmark, and down again to find it; then the right hand comes
          // off the map and points the way, the head going after it, and goes back under its half
          const double look = pulse(u, 0.14, 0.2, 0.3, 0.38), way = pulse(u, 0.52, 0.62, 0.8, 0.9);
          p.hips(0.02 + 0.008 * sin(a), -0.03, 0, 0, 6 * look - 3 * way, 2);
          p.spine(6 - 4 * look - 5 * way, 8 * look - 4 * way, 0);
          p.head(24 - 28 * look - 24 * way, 22 * look - 6 * way, 0);
          p.arm(L, rest({.shrug = 3, .wrist = V3{35, 0, 0}}));
          p.reach(L, {.at = at(L, on(0, -0.03, 0.002)), .space = "body", .point = "grip", .elbow = {0.7, -1, -0.1}, .roll = 72});
          p.grip(L, {.up = U, .fwd = F});
          p.arm(R, rest({.shrug = 3 + 4 * way, .wrist = mix3({35, 0, 0}, {0, 0, 0}, way)}));
          p.reach(R, {.at = mix3(at(R, on(0.1, -0.045, 0.016)), {0.16, 0.14, 0.62}, way), .space = "body", .point = "grip", .elbow = {0.7, -1, -0.1}, .roll = lerp(72, -50, way)});
          p.fingers(L, 0, {}, -0.8).fingers(R, 0.85 * way, 0, 0.15 + 0.4 * way);
          p.foot(L, {.x = 0.09, .z = 0.04, .yaw = 22});
          p.foot(R, {.x = -0.05, .z = -0.02, .yaw = 12});
        };
      }()};

    d["Type"] = {.label = "Type", .group = "Act", .duration = 1.2, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        // at a console or a keyboard at waist height: hands wandering over it, fingers tapping
        p.hips(0, -0.03, 0, 2, 0, 0);
        p.spine(8, 0, 0);
        p.head(16, 6 * sin(a), 0);
        for (Hand side : {L, R}) {
          const double g = side == L ? 0 : PI;
          const double tap = max(0, sin(4 * a + g));
          p.arm(side, rest({.wrist = V3{-12 + 10 * tap, 0, 0}}));
          p.reach(side, {.at = {0.11 + 0.03 * sin(a + g * 0.6), -0.1 - 0.012 * tap, 0.38}, .elbow = {0.6, -1, -0.2}, .roll = -80});
          p.fingers(side, 0.35 + 0.15 * tap, 0.2 + 0.4 * tap);
        }
        p.foot(L, {.x = 0.07, .z = 0.02, .yaw = 16});
        p.foot(R, {.x = -0.07, .z = -0.02, .yaw = 14});
      }};

    d["Catch"] = {.label = "Catch", .group = "Act", .duration = 1.2, .loop = false,
      .fn = [] {
        const Curve ready = curve({{0, 0}, {0.28, 1}, {0.92, 1}, {1.14, 0}, {1.2, 0}});
        const Curve take = curve({{0, 0}, {0.42, 0}, {0.58, 1.08}, {0.85, 1}, {1.14, 0}, {1.2, 0}});
        // the foot goes back under the catch; it comes home only once the body is forward again, over the other foot
        const Curve back = curve({{0, 0}, {0.42, 0}, {0.58, 1}, {0.98, 1}, {1.14, 0}, {1.2, 0}});
        const Curve give = curve({{0, 0}, {0.42, 0}, {0.6, 1.1}, {0.82, 1}, {1.0, 0}, {1.2, 0}});
        return [=](Pose& p, double t) {
          stand(p);
          const double r = clamp(ready(t), 0, 1);
          const double k = take(t);
          const double c = clamp(k, 0, 1);
          const double g = give(t);
          // hands out to meet it, then giving with it in to the chest
          p.hips(0, -0.03 - 0.08 * r - 0.02 * clamp(g, 0, 1), -0.05 * g, 4 * r - 6 * g, 0, 0);
          p.spine(6 * r - 8 * k, 0, 0);
          p.head(-6 * r + 10 * c, 0, 0);
          for (Hand side : {L, R}) {
            // one hand is there first
            const double m = side == L ? clamp(ready(t - 0.03), 0, 1) : r;
            p.arm(side, rest({.shrug = 4 * m, .wrist = V3{-30 * m * (1 - c), 0, 0}}));
            p.reach(side, {.at = mix3({0.1, 0.12, 0.46}, {0.09, -0.02, 0.22}, c), .elbow = {0.6, -1, 0}, .roll = -20, .mix = m});
          }
          p.fingers(both, lerp(0.45, lerp(0.05, 0.6, c), r));
          p.foot(R, {.x = -0.06, .y = hopOver((t - 0.42) / 0.16, 0.04) + hopOver((t - 0.98) / 0.16, 0.04), .z = -0.02 - 0.12 * back(t), .yaw = 20});
          weigh(p, 0.5 * pulse(t, 0.3, 0.42, 0.56, 0.66) + 0.9 * pulse(t, 0.84, 0.97, 1.12, 1.2));
        };
      }()};

    d["Search"] = {.label = "Search", .group = "Act", .duration = 2.4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        // crouched over a chest or a bag, both hands going through it
        p.hips(0, -0.47, -0.12, 24, 0, 0);
        p.spine(26, 10 * sin(a), 0);
        p.head(-6, 16 * sin(a * 2), 0);
        for (Hand side : {L, R}) {
          const double ph = 2 * a + (side == L ? 0 : PI);
          p.arm(side, rest({.wrist = V3{-10 + 20 * sin(ph), 0, 0}}));
          p.reach(side, {.at = {0.1 + 0.05 * cos(ph), 0.34 + 0.07 * sin(ph), 0.5 + 0.06 * cos(ph)}, .space = "world", .elbow = {0.8, -0.6, -0.2}, .roll = -60});
          p.fingers(side, 0.45 + 0.3 * sin(ph));
        }
        p.foot(L, {.x = 0.12, .z = 0.08, .yaw = 26});
        p.foot(R, {.x = -0.12, .z = -0.12, .pitch = 30, .yaw = 20});
      }};

    d["Drive"] = {.label = "Drive", .group = "Act", .duration = 3, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        const double d = 0.512;  // thigh length in leg lengths: the seat is where Sit puts it
        const double steer = 22 * sin(a);
        // in a seat, hands at ten to two on a wheel that goes a little each way, a foot on the pedal
        p.hips(0, -d + 0.03, -0.07, -12, 0, 0);
        p.spine(14, -3 * sin(a), 2 * sin(a));
        p.head(-2, 8 * sin(a), 0);
        for (Hand side : {L, R}) {
          const double ang = (30 + (side == L ? -steer : steer)) * DEG;
          p.arm(side, rest({.shrug = 3}));
          p.reach(side, {.at = {0.17 * cos(ang), 0.02 + 0.17 * sin(ang), 0.44}, .space = "body", .elbow = {0.7, -1, 0}, .roll = -30});
        }
        p.fingers(both, 0.9);
        p.foot(L, {.x = 0.12, .z = d - 0.05, .yaw = 14});
        p.foot(R, {.x = -0.1, .z = d + 0.16, .pitch = -14 + 4 * sin(2 * a), .yaw = 8});
      }};

    d["Ride"] = {.label = "Ride", .group = "Act", .duration = 0.7, .loop = true, .speed = 6,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        // astride a mount at a gallop: seat going up and down, back taking it up, hands low on the reins
        p.hips(0, -0.2 + 0.035 * sin(a), 0.01 * cos(a), 10 + 5 * cos(a), 0, 0);
        p.spine(4 - 7 * cos(a), 0, 0);
        p.head(-10 + 3 * cos(a), 0, 0);
        for (Hand side : {L, R}) {
          p.arm(side, REST);
          p.reach(side, {.at = {0.07, -0.16 + 0.03 * sin(a + 0.6), 0.34 + 0.03 * cos(a)}, .space = "body", .elbow = {0.6, -1, -0.2}, .roll = -20});
        }
        p.fingers(both, 0.9);
        p.foot(L, {.x = 0.3, .y = 0.24 + 0.01 * sin(a), .z = 0.06, .pitch = -10, .yaw = 22});
        p.foot(R, {.x = -0.3, .y = 0.24 + 0.01 * sin(a), .z = 0.06, .pitch = -10, .yaw = 22});
      }};

    // ---- tool work -----------------------------------------------------------------

    d["Chop"] = {.label = "Chop", .group = "Work", .duration = 1.3, .loop = true,
      .fn = [] {
        // +1 wound up over the right shoulder, -1 struck through low on the left: a slow lift, a held top, and down fast
        const Curve sw = curve({{0, 0}, {0.38, 1}, {0.5, 1.04}, {0.66, -1.06}, {0.76, -0.97}, {0.9, -0.4}}, true);
        // the knees give as the blade bites, and come up again
        const Curve bite = curve({{0, 0}, {0.62, 0}, {0.7, 1}, {0.86, 0}}, true);
        return [=](Pose& p, double, double u) {
          // the hips unwind first, the chest after them and the hands last
          const double hip = sw(u + 0.025);
          const double w = sw(u);
          const double k = clamp((1 - w) / 2, 0, 1);
          const double kb = k;
          // an axe into a trunk: two hands, the whole body unwinding behind it
          p.hips(0.02 * hip, -0.1 - 0.05 * kb - 0.025 * bite(u), 0, 6 + 8 * kb, -22 * hip, 0);
          p.spine(8 + 14 * kb, -24 * w, 0);
          p.head(4, 26 * w, 0);
          p.arm(L, rest({.shrug = 4 + 6 * (1 - k)}));
          p.arm(R, rest({.shrug = 4 + 8 * (1 - k)}));
          p.reach(R, {.at = mix3({0.2, 0.34, 0.02}, {-0.14, -0.2, 0.42}, k), .space = "body", .elbow = {0.6, -1, 0}});
          p.reach(L, {.at = mix3({-0.14, 0.3, 0.1}, {0.2, -0.24, 0.38}, k), .space = "body", .elbow = {0.6, -1, 0}});
          p.fingers(both, 1);
          // the head behind the right shoulder at the top, and in the trunk ahead and to the left at the bottom
          const double g = 1 - 2 * k;
          p.grip(R, swung(g >= 0 ? mix3({-0.2, 0.95, 0.2}, {-0.45, 0.35, -0.82}, g) : mix3({-0.2, 0.95, 0.2}, {0.5, -0.1, 0.86}, -g), {0.89, 0.27, -0.37}));
          p.foot(L, {.x = 0.1, .z = 0.14, .yaw = 10});
          p.foot(R, {.x = -0.12, .z = -0.14, .pitch = 20 * kb, .yaw = 40});
        };
      }()};

    d["Mine"] = {.label = "Mine", .group = "Work", .duration = 1.2, .loop = true,
      .fn = [] {
        // a heavy head: lifted slowly with the legs and the back, held a moment at the top, and let fall
        const Curve sw = curve({{0, 0}, {0.36, 1}, {0.48, 1.04}, {0.655, -1.05}, {0.76, -0.97}, {0.9, -0.4}}, true);
        const Curve bite = curve({{0, 0}, {0.62, 0}, {0.7, 1}, {0.88, 0}}, true);
        return [=](Pose& p, double, double u) {
          // the legs and the back start it down, the arms follow
          const double body = clamp((1 - sw(u + 0.02)) / 2, 0, 1.03);
          const double k = clamp((1 - sw(u - 0.015)) / 2, 0, 1.03);
          // a pick taken back over the head and brought down in front with the knees
          p.hips(0, -0.06 - 0.06 * body - 0.03 * bite(u), -0.05 * body, 4 + 17 * body, 0, 0);
          p.spine(lerp(-12, 26, body), 0, 0);
          p.head(lerp(8, -16, body), 0, 0);
          p.arm(L, rest({.shrug = 12 * (1 - k)}));
          p.arm(R, rest({.shrug = 14 * (1 - k)}));
          const V3 pole{lerp(1, 0.5, k), lerp(0.2, -1, k), lerp(0.3, 0, k)};
          const double kk = clamp(k, 0, 1);
          const V3 haft = unit(kk < 0.5 ? mix3({0, 0.3, -0.95}, {0, 0.85, 0.5}, kk * 2) : mix3({0, 0.85, 0.5}, {0, -0.35, 0.94}, kk * 2 - 1));
          // (the left fist on the haft beside the right one, towards the head, whichever way that is)
          const V3 H = mix3({0.05, 0.5, 0.02}, {0.05, -0.1, 0.5}, k);
          p.reach(R, {.at = H, .elbow = pole});
          p.reach(L, {.at = {0.02, H[1] + 0.1 * haft[1], H[2] + 0.1 * haft[2]}, .elbow = pole});
          p.fingers(both, 1);
          p.grip(R, swung(haft, {1, 0, 0}));
          p.foot(L, {.x = 0.1, .z = 0.1, .yaw = 14});
          p.foot(R, {.x = -0.1, .z = -0.08, .yaw = 24});
        };
      }()};

    d["Dig"] = {.label = "Dig", .group = "Work", .duration = 2, .loop = true,
      .fn = [] {
        // a spade of a metre, held by the crossbar at its top with the shaft out along the knuckles: where that fist is and
        // where the point of the blade is, in metres from the figure's place (to its left, up, ahead), round the loop.
        // Raised over the spot and driven in with the weight on it; pressed home; levered back, the handle down beside the
        // hip; lifted and swung to the left, the load thrown off the blade; and back over the spot
        struct Key { double u; V3 top, tip; };
        const List<Key> KEYS = {
          {0, {-0.1, 1.05, 0.25}, {0.02, 0.07, 0.46}},
          {0.11, {-0.1, 1.1, 0.24}, {0.02, 0.12, 0.46}},
          {0.2, {-0.09, 0.85, 0.28}, {0.02, -0.14, 0.47}},
          {0.28, {-0.09, 0.82, 0.28}, {0.02, -0.17, 0.47}},
          {0.44, {-0.16, 0.8, 0.1}, {0.05, -0.02, 0.72}},
          {0.56, {-0.16, 0.9, 0.12}, {0.42, 0.4, 0.62}},
          {0.62, {-0.14, 0.95, 0.16}, {0.66, 0.7, 0.42}},
          {0.7, {-0.12, 0.96, 0.21}, {0.74, 0.84, 0.3}},
          {0.86, {-0.11, 1.0, 0.26}, {0.3, 0.5, 0.5}},
        };
        const auto path = [&](V3 Key::*what) {
          std::array<Curve, 3> ways;
          for (int k = 0; k < 3; k++) {
            List<V2> way;
            for (const Key& key : KEYS) way.push_back({key.u, (key.*what)[k]});
            ways[k] = curve(way, true);
          }
          return ways;
        };
        const auto top = path(&Key::top), tip = path(&Key::tip);
        // the other hand, down the shaft from the top: close under it to drive the blade in, further down to lift it
        const Curve apart = curve({{0, 0.17}, {0.2, 0.17}, {0.3, 0.2}, {0.44, 0.24}, {0.56, 0.42}, {0.64, 0.46}, {0.72, 0.46}, {0.86, 0.3}}, true);
        return [=](Pose& p, double, double u) {
          // the spade is a metre for anyone and the ground is the ground: a small body has its hands lower, as high on it as
          // on any, and the spade lies flatter to come to the same depth
          const double b = clamp(p.size / 0.963, 0.6, 1.12), deep = max(0, b - 1) / 0.12;
          const double ty = tip[1](u) * (tip[1](u) > 0 ? b : 1);
          // a tall body's hand comes down to the spade where the blade is in the ground: it is no longer for it
          const V3 T{top[0](u) * b, min(top[1](u) * b, ty + 0.99), top[2](u) * b};
          const double dy = ty - T[1];
          const double hx = tip[0](u) - top[0](u), hz = tip[2](u) - top[2](u), h = sqrt(max(0.03, 1 - dy * dy)) / hyp(hx, hz);
          const V3 D = unit({hx * h, dy, hz * h});
          const double k = apart(u);
          const V3 low{T[0] + D[0] * k, T[1] + D[1] * k, T[2] + D[2] * k};
          const double down = pulse(u, 0.11, 0.2, 0.3, 0.5);
          const double pry = pulse(u, 0.28, 0.44, 0.5, 0.6);
          const double toss = pulse(u, 0.46, 0.62, 0.7, 0.92);
          // the back stays down over the low hands till the load is off the ground, and comes up with it
          const double bent = pulse(u, 0.28, 0.44, 0.54, 0.7);
          // the weight comes down on the spade and goes back as the handle does; the trunk turns after the load
          p.hips(0.02 * toss, -0.07 - (0.07 + 0.08 * deep) * down - 0.14 * bent + 0.02 * toss, -0.02 - 0.05 * pry, 8 + (12 + 6 * deep) * down + 14 * bent + 4 * toss, 12 * toss - 4 * down, 0);
          weigh(p, 0.5 * down - 0.3 * pry + 0.5 * toss);
          p.spine(10 + 14 * down + 16 * bent + 2 * toss, 18 * toss, 0);
          p.head(12 - 6 * pry, -4 * toss + 14 * pulse(u, 0.58, 0.66, 0.74, 0.9), 0);
          p.arm(R, rest({.shrug = 4 + 5 * down}));
          p.reach(R, {.at = at(R, T, p.size), .space = "world", .point = "grip", .elbow = {1, -0.2 + 0.5 * (bent - pry), -0.5}, .roll = -70});
          p.arm(L, rest({.shrug = 3}));
          p.reach(L, {.at = at(L, low, p.size), .space = "world", .point = "grip", .elbow = {0.8, -0.6, -0.2}, .roll = lerp(-60, 40, smoothstep(0.3, 0.5, u) * (1 - smoothstep(0.8, 0.95, u)))});
          // the crossbar lies level across the shaft, the thumb to the inside; over the throw the blade is turned to shed its load
          const double tip90 = 0.9 * pulse(u, 0.6, 0.68, 0.74, 0.88);
          p.grip(R, {.up = unit({D[2] + 0.2, tip90 + 0.5 * pry, -D[0]}), .fwd = D, .lead = "fwd"});
          p.fingers(both, 1);
          p.foot(L, {.x = 0.11, .z = 0.12, .yaw = 16});
          p.foot(R, {.x = -0.11, .z = -0.1, .yaw = 28});
        };
      }()};

    d["Hammer"] = {.label = "Hammer", .group = "Work", .duration = 0.8, .loop = true,
      .fn = [] {
        const Curve lift = curve({{0, 0}, {0.4, 1}, {0.55, 1.03}, {0.68, 0}, {0.75, 0.06}, {0.85, 0}}, true);
        return [=](Pose& p, double, double u) {
          // at a bench or an anvil: one hand steadies the work, the other brings the hammer down on it
          const bool told = isTold(p.work());
          const double h = told ? falls(u) : lift(u), jolt = pulse(u, 0.64, 0.7, 0.72, 0.86);
          p.arm(R, rest({.shrug = 6 * h}));
          p.foot(L, {.x = 0.08, .z = 0.06, .yaw = 14});
          p.foot(R, {.x = -0.09, .z = -0.06, .yaw = 22});
          if (told) {
            // the top as high and as far ahead as the character was told: the face of the hammer comes down on it there
            const double top = benchTop(p.work(), 0.8), z = benchAhead(p.work(), BENCH_AHEAD.Hammer);
            atBench(p, top, z - BENCH_AHEAD.Hammer, h, jolt);
            hammers(p, HAMMER_FACE, {-0.04, top, z}, h, pow(falls(u - 0.015), 0.8));
            steadies(p, top, z - 0.02);
            p.fingers(R, 1);
            return;
          }
          p.hips(0, -0.05 + 0.008 * h - 0.012 * jolt, 0, 6, -2 * h, 0);
          p.spine(14 - 5 * h, -6 * h, 0);
          p.head(18 - 3 * lift(u - 0.04), 2 * h, 0);
          p.reach(R, {.at = mix3({0.1, -0.2, 0.3}, {0.24, 0.14, 0.16}, h), .elbow = {0.7, -1, -0.2}, .roll = -20});
          // the head comes down on the work ahead of the hand that steadies it, and goes up beside the ear, not before the face
          p.grip(R, swung(unit(mix3({0.22, -0.1, 0.97}, {-0.3, 0.75, -0.55}, lift(u - 0.03))), {1, 0, 0}));
          p.arm(L, REST);
          p.reach(L, {.at = {0.08, -0.22, 0.36}, .elbow = {0.6, -1, -0.2}, .roll = -60});
          p.fingers(R, 1).fingers(L, 0.5);
        };
      }()};

    d["Chisel"] = {.label = "Chisel", .group = "Work", .duration = 0.8, .loop = true,
      .fn = [] {
        using props::CHISEL;
        const Curve lift = curve({{0, 0}, {0.4, 1}, {0.55, 1.03}, {0.68, 0}, {0.75, 0.06}, {0.85, 0}}, true);
        // the chisel in the left fist, its edge on a bench at hip height and its head leant a little to the mallet; the
        // mallet comes across from the right, its face down on the head of the chisel (26 cm up its haft, 7 cm off it)
        const V3 UC = CHISEL_UP(), FIST{0.03, -0.2, 0.36};
        const V3 HEAD{FIST[0] + CHISEL.head * UC[0], FIST[1] + CHISEL.head * UC[1], FIST[2] + CHISEL.head * UC[2]};
        const V3 U0 = unit({0.75, 0, 0.66}), HIT{-(HEAD[0] - 0.262 * U0[0]), HEAD[1] + 0.074, HEAD[2] - 0.262 * U0[2]};
        return [=](Pose& p, double, double u) {
          const bool told = isTold(p.work());
          const double h = told ? falls(u) : lift(u), late = pow(max(0, h), 0.8), jolt = pulse(u, 0.64, 0.7, 0.72, 0.86);
          // (told a height, the struck end of the chisel is there, 21 cm over what its edge is on)
          const V3 head = chiselHead(p.work());
          const double z = head[2];
          if (told) atBench(p, head[1] - 0.1, z - BENCH_AHEAD.Chisel, h, jolt);
          else {
            p.hips(0, -0.045 + 0.008 * h - 0.01 * jolt, 0, 5, -3 * h, 0);
            p.spine(13 - 4 * h, -8 * h, 0);
            p.head(20 - 3 * late, 3 * h, 0);
          }
          p.arm(L, REST);
          if (told) p.reach(L, {.at = at(L, {head[0] - CHISEL.head * UC[0], head[1] - CHISEL.head * UC[1], head[2] - CHISEL.head * UC[2]}, p.size), .space = "world", .point = "grip", .elbow = {0.6, -1, -0.2}});
          else p.reach(L, {.at = {FIST[0], FIST[1] - 0.004 * jolt, FIST[2]}, .space = "body", .point = "grip", .elbow = {0.6, -1, -0.2}});
          p.grip(L, {.up = UC, .fwd = {0, 0, 1}});
          // (the hand goes up beside the shoulder, the head of the mallet further than the hand; face and hand come down together, onto the mark)
          p.arm(R, rest({.shrug = 6 * h}));
          if (told) p.reach(R, {.at = at(R, mix3(behind(head, U0, MALLET_FACE), {-0.3, 1.24 * p.size + 0.4 * (head[1] - p.size), 0.5 * z}, h), p.size), .space = "world", .point = "grip", .elbow = {0.8, -0.8, -0.4}});
          else p.reach(R, {.at = mix3(HIT, {0.23, 0.12, 0.17}, h), .space = "body", .point = "grip", .elbow = {0.8, -0.8, -0.4}});
          const V3 up = unit(mix3(U0, {0.3, 0.85, -0.3}, late)), f0 = mix3({0, -1, 0}, {0.25, -0.3, 0.9}, late);
          const double d = f0[0] * up[0] + f0[1] * up[1] + f0[2] * up[2];
          p.grip(R, {.up = up, .fwd = unit({f0[0] - d * up[0], f0[1] - d * up[1], f0[2] - d * up[2]})});
          p.fingers(both, 1);
          p.foot(L, {.x = 0.08, .z = 0.07, .yaw = 12});
          p.foot(R, {.x = -0.1, .z = -0.07, .yaw = 24});
        };
      }()};

    d["Repair"] = {.label = "Repair", .group = "Work", .duration = 3.6, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        // at a machine with its works at chest height: one hand flat on it, the other cranking a wrench round a bolt, then a lean in to see how it sits
        const double look = pulse(u, 0.6, 0.7, 0.88, 0.97);
        const double turn = (1 - look) * sin(a * 5);
        // the hips go back as the chest goes in, so that the hand on the machine stays where it is
        p.hips(0.02, -0.04 - 0.02 * look, 0.02 - 0.035 * look, 5 + 3 * look, -8, 0);
        p.spine(7 + 7 * look, -6 + 3 * turn, -4 * look);
        p.head(6 + 8 * look, -4 - 6 * look, 9 * look);
        p.arm(L, rest({.shrug = 5, .wrist = V3{-55, 0, 0}}));
        p.reach(L, {.at = {0.26, 0.03, 0.4}, .space = "body", .elbow = {0.9, -0.6, -0.2}, .roll = -80});
        // the hand goes round the bolt at the wrench's length, and the wrench points from the hand at the bolt
        const double phi = (42 + 30 * turn) * DEG;
        const double WRENCH = 0.16;
        p.arm(R, rest({.shrug = 3 + 3 * turn}));
        // (the hand tips over as it comes down, which takes the grip further than the wrist: the wrist goes less far for it)
        p.reach(R, {.at = {-0.02 + WRENCH * cos(phi), 0.1 - WRENCH * (0.67 + 0.72 * (sin(phi) - 0.67)), 0.4 - 0.05 * look}, .space = "body", .elbow = {0.8, -0.9, -0.2}, .roll = -30});
        p.grip(R, {.up = {cos(phi), sin(phi), 0.12}, .fwd = {0, 0, 1}});
        p.fingers(R, 1).fingers(L, 0.12);
        p.foot(L, {.x = 0.08, .z = 0.11, .yaw = 10});
        p.foot(R, {.x = -0.1, .z = -0.08, .yaw = 26});
      }};

    d["Fish"] = {.label = "Fish", .group = "Work", .duration = 4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double a = u * TAU;
        // a rod held out from the belt: waiting, a bite snatched at, a few turns of the reel
        const double tug = pulse(u, 0.55, 0.62, 0.66, 0.8);
        const double reel = pulse(u, 0.66, 0.74, 0.92, 0.98);
        const double ph = a * 8;
        p.hips(0.02, -0.04, -0.03 * tug, -3 - 8 * tug, 0, 0);
        p.spine(-2 - 8 * tug + sin(a), -6, 0);
        p.head(-4 + 6 * tug, -4, 0);
        p.arm(R, REST);
        p.reach(R, {.at = {0.1, -0.14 + 0.1 * tug, 0.3 - 0.06 * tug}, .space = "body", .elbow = {0.6, -1, -0.2}});
        p.arm(L, REST);
        p.reach(L, {.at = {0.03 * cos(ph) * reel, -0.2 + 0.03 * sin(ph) * reel + 0.08 * tug, 0.2}, .space = "body", .elbow = {0.7, -1, -0.2}});
        p.fingers(R, 1).fingers(L, 0.8);
        p.grip(R, {.up = mix3({0.04, 0.5, 0.86}, {0, 0.9, 0.44}, tug), .fwd = {0, -0.6, 0.8}});  // out over the water, and whipped up at the bite
        p.foot(L, {.x = 0.08, .z = 0.1, .yaw = 12});
        p.foot(R, {.x = -0.08, .z = -0.08, .yaw = 26});
      }};

    d["Gather"] = {.label = "Gather", .group = "Work", .duration = 2.4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        // on one knee, picking from the ground ahead and stowing it at the hip
        const double pick = pulse(u, 0.05, 0.25, 0.3, 0.5);
        const double stow = pulse(u, 0.5, 0.68, 0.74, 0.95);
        const double held = smoothstep(0.22, 0.3, u) * (1 - smoothstep(0.72, 0.8, u));
        p.hips(-0.01, -0.515, 0, 6 + 14 * pick, 0, 0);
        p.spine(10 + 16 * pick, -8 * pick + 10 * stow, 0);
        p.head(14 - 6 * pick + 4 * stow, -10 * stow, 0);
        p.arm(L, rest({.wrist = V3{-35, 0, 0}}));
        p.reach(L, {.at = {0.1, 0.05, 0.33}, .space = "hips", .elbow = {0.9, -0.6, -0.2}});
        p.arm(R, REST);
        p.reach(R, {.at = mix3(mix3({0.2, 0.5, 0.2}, {0.14, 0.14, 0.62}, pick), {0.26, 0.6, -0.05}, stow), .space = "world", .elbow = {1, -0.5, -0.3}, .roll = -40});
        p.fingers(L, 0.4).fingers(R, lerp(0.25, 0.8, held));
        kneelFeet(p);
      }};

    d["Water"] = {.label = "Water", .group = "Work", .duration = 3, .loop = true,
      .fn = [](Pose& p, double, double u) {
        const double s = sin(u * TAU);
        // a watering can held out and tipped, swept from side to side over the bed
        p.hips(0.02 * s, -0.04, 0, 5, 8 * s, 0);
        p.spine(8, 14 * s, 0);
        p.head(14, 6 * s, 0);
        p.arm(R, rest({.wrist = V3{-20, 0, 0}}));
        p.reach(R, {.at = {0.12 - 0.16 * s, -0.1, 0.42}, .space = "body", .elbow = {0.6, -1, 0}, .roll = -35});
        p.arm(L, {.raise = -62, .swing = -8, .twist = -8, .elbow = 36});
        p.fingers(R, 1).fingers(L, 0.45);
        p.grip(R, {.up = {0, 1, 0}, .fwd = {0.3 * s, -0.45, 0.9}, .lead = "fwd"});  // hung from its handle, the spout tipped down ahead
        p.foot(L, {.x = 0.1, .z = 0.04, .yaw = 20});
        p.foot(R, {.x = -0.1, .z = -0.02, .yaw = 18});
      }};
    return d;
  }();
  return all;
}

}  // namespace fx::anim
