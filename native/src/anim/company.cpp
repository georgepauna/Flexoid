#include "company.h"
#include "../core/math.h"
#include "../props/standing.h"
#include "chores.h"
#include "living.h"
#include "moves.h"
#include "story.h"

namespace fx::anim {

/**
 * In company: two in a waltz, a ring of dancers hand in hand, the steps of a village dance, an auctioneer over the
 * block, a wall that is not there, someone carried off over a shoulder; two pieces of work, the folding of the linen
 * and the shearing of a sheep; and a shirt pulled on over the head.
 */

namespace {

/** Where a foot is in the box, and how far up on its way. */
struct Step { double x, z, up; };
struct Box { Step L, R; double rise, x, z; };
/**
 * One round of the box step, `v` 0..1, for whoever goes forward with the left foot at 0 and back with the right at the
 * half: where the body and each foot are, in leg lengths from the middle of the box. The other one is half a round on.
 */
Box box(double v) {
  // six beats: forward, aside, together, back, aside, together; a step is on its way over the last half of the beat before
  const double A = 0.2, B = 0.2;
  v -= floor(v);
  const auto go = [v](double beat) { return smoothstep(beat / 6 - 0.1, beat / 6 + 0.012, v) + smoothstep(beat / 6 + 0.9, beat / 6 + 1.012, v); };
  const auto hop = [v](double beat) {
    const double k = (v - beat / 6 + 0.1) / 0.112;
    return max(hopOver(k, 1), hopOver(k - 1 / 0.112, 1));
  };
  // z: left forward on 0, right on 1; right back on 3, left on 4. x: right aside on 1, left on 2; left aside on 4, right on 5
  const double lz = go(0) - go(4), rz = go(1) - go(3), rx = go(1) - go(5), lx = go(2) - go(4);
  const Step l{B * (0.5 - lx), A * (lz - 0.5), max(hop(0), hop(2), hop(4))}, r{B * (0.5 - rx), A * (rz - 0.5), max(hop(1), hop(3), hop(5))};
  const double rise = 0.5 - 0.5 * cos(2 * TAU * (v - 0.02));
  return {l, r, rise, (l.x + r.x) / 2, (l.z + r.z) / 2};
}
/** The weight, the trunk and the feet of one who waltzes. */
void waltz(Pose& p, double v, double u) {
  const Box s = box(v);
  const double a = u * TAU;
  p.hips(s.x, -0.075 + 0.045 * s.rise, s.z, 1, 3 * sin(a), 2.5 * sin(a + 0.6));
  p.spine(-5, -2 * sin(a), -1.5 * sin(a + 0.6));
  p.foot(L, {.x = s.L.x + 0.01, .y = 0.02 * s.L.up, .z = s.L.z, .pitch = 12 * s.rise * (1 - s.L.up) + 10 * s.L.up, .yaw = 5});
  p.foot(R, {.x = s.R.x - 0.01, .y = 0.02 * s.R.up, .z = s.R.z, .pitch = 12 * s.rise * (1 - s.R.up) + 10 * s.R.up, .yaw = 5});
}

constexpr auto& F = COMPANY.Fold;
/** The middle of what is folded, on a table; the flank of the sheep; the block the gavel comes down on. */
constexpr V3 TABLE{0, 0.9, 0.47}, FLEECE{0.02, 0.56, 0.44}, BLOCK{-0.16, 1.06, 0.42};
/** How far over the left half is, and the near one, 0..1. */
double left(double t) { return smoothstep(F.take, F.over, t); }
double near(double t) { return smoothstep(F.near, F.up, t); }

/** The keys of a part of the linen that goes over as `way` says, from one moment to another. */
List<V2> turning(double (*way)(double), double from, double to) {
  List<V2> keys;
  for (int i = 0; i < 13; i++) {
    const double t = lerp(from, to, i / 12.0);
    keys.push_back({t, way(t)});
  }
  return keys;
}

/** The same mark at several moments. */
List<ClipMark> m(const MarkKind& kind, Bone bone, const Doubles& t) {
  List<ClipMark> marks;
  for (double x : t) marks.push_back({x, kind, bone});
  return marks;
}
List<ClipMark> joined(std::initializer_list<List<ClipMark>> some) {
  List<ClipMark> marks;
  for (const auto& s : some) marks.insert(marks.end(), s.begin(), s.end());
  return marks;
}
List<ClipMark> inOrder(List<ClipMark> marks) {
  std::stable_sort(marks.begin(), marks.end(), [](const ClipMark& a, const ClipMark& b) { return a.t < b.t; });
  return marks;
}

}  // namespace

const Named<ClipDef>& COMPANY_CLIPS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    d["Waltz"] = {.label = "Waltz, leading", .group = "Feel", .duration = 6 * WALTZ.beat, .loop = true,
      .fn = [](Pose& p, double, double u) {
        // the box: forward, aside, together, back, aside, together, down on the first of each three and up on the others. The
        // left hand has the other one's right, out to the side at the height of the shoulder; the right one is under the shoulder blade
        waltz(p, u, u);
        p.head(2, 14 + 4 * sin(u * TAU), 0);
        p.arm(L, rest({.shrug = 3}));
        p.reach(L, {.at = {0.55, 0.1, WALTZ.apart / 2 - 0.01}, .space = "body", .point = "grip", .elbow = {0.4, -1, -0.5}});
        p.grip(L, {.up = {0.1, 0.8, 0.5}, .fwd = {-0.3, 0.6, -0.5}, .mix = 0.7});
        p.arm(R, rest({.shrug = 5}));
        p.reach(R, {.at = {0.13, 0.02, 0.56}, .space = "body", .point = "grip", .elbow = {1, -0.2, -0.1}});
        p.grip(R, {.up = {0, 1, 0.1}, .fwd = {1, 0.05, -0.25}, .mix = 0.9});
        p.fingers(L, 0.55).fingers(R, 0.16);
      }};

    d["WaltzFollow"] = {.label = "Waltz, following", .group = "Feel", .duration = 6 * WALTZ.beat, .loop = true,
      .fn = [](Pose& p, double, double u) {
        // the same box from its other half, so that the two go as one: back with the right foot as the leader's left comes forward
        waltz(p, u + 0.5, u + 0.5);
        p.head(-2, 18 - 4 * sin(u * TAU), 4);
        p.arm(R, rest({.shrug = 3}));
        p.reach(R, {.at = {0.55, 0.1, WALTZ.apart / 2 - 0.01}, .space = "body", .point = "grip", .elbow = {0.4, -1, -0.5}});
        p.grip(R, {.up = {-0.1, 0.8, 0.5}, .fwd = {0.4, 0.5, -0.5}, .mix = 0.7});
        p.arm(L, rest({.shrug = 6}));
        p.reach(L, {.at = {0.21, 0.13, WALTZ.apart - 0.04}, .space = "body", .point = "grip", .elbow = {1, -0.35, -0.2}});
        p.grip(L, {.up = {-0.9, 0.1, 0.2}, .fwd = {0.05, -0.9, 0.4}, .mix = 0.9});
        p.fingers(R, 0.45).fingers(L, 0.2);
      }};

    d["RingDance"] = {.label = "Dance in a ring", .group = "Feel", .duration = 4, .loop = true,
      .fn = [] {
        // hand in hand with whoever is on either side, faces to the middle: aside, together, aside and a kick across, all to the
        // left; and the same back. A hop under every beat
        const double X = 0.2;
        const Curve weight = curve({{0, -0.085}, {0.06, -0.04}, {0.15, X + 0.05}, {0.2, X + 0.06}, {0.28, X - 0.06}, {0.31, X - 0.03}, {0.41, 2 * X + 0.08}, {0.5, 2 * X + 0.085}});
        const auto up = [](double u, double a, double h) { return h * hopOver((u - a) / 0.11, 1); };
        return [=](Pose& p, double, double u) {
          const double v = u < 0.5 ? u : u - 0.5, m = u < 0.5 ? 1 : -1;  // (the way back is the way there, the other way round)
          const double beat = 0.5 - 0.5 * cos(u * TAU * 8);
          // over the first half: lead foot aside, the other to it, lead aside, the other kicked across
          const double s1 = smoothstep(0, 0.1, v), s2 = smoothstep(0.125, 0.225, v), s3 = smoothstep(0.25, 0.35, v), kick = pulse(v, 0.36, 0.42, 0.44, 0.5), lead = (s1 + s3) * X, trail = s2 * X;
          const double from = m > 0 ? -X : X, body = from + m * weight(v);  // (over the foot that stands)
          const double leads = from + m * lead, trails = from + m * (trail + X * smoothstep(0.4, 0.5, v));
          p.hips(body + 0.02 * m * kick, -0.07 + 0.045 * beat, 0, 3, -5 * m * kick, 2 * m * sin(v * TAU));
          p.spine(-3, 4 * m * kick, -2 * m * sin(v * TAU));
          p.head(-4 + 3 * beat, 16 * m * (1 - 2 * smoothstep(0.42, 0.5, v)), 0);
          for (Hand side : {L, R}) {
            p.arm(side, rest({.shrug = 3}));
            p.reach(side, {.at = {0.45, -0.24 + 0.05 * beat, 0.13}, .space = "body", .point = "grip", .elbow = {0.5, -0.6, -0.8}});
            p.grip(side, {.up = {0, 0.1, 1}, .fwd = {side == L ? 1.0 : -1.0, -0.4, 0}, .mix = 0.7});
          }
          p.fingers(both, 0.6);
          p.foot(m > 0 ? L : R, {.x = leads, .y = up(v, 0, 0.05) + up(v, 0.25, 0.05), .z = 0, .pitch = 14 * beat, .yaw = 12});
          p.foot(m > 0 ? R : L, {.x = trails - m * 0.16 * kick, .y = up(v, 0.12, 0.05) + 0.16 * kick, .z = 0.3 * kick, .pitch = 14 * beat * (1 - kick) + 24 * kick, .yaw = 12, .free = kick});
        };
      }()};

    d["FolkDance"] = {.label = "Dance a jig", .group = "Feel", .duration = 3.2, .loop = true,
      .fn = [](Pose& p, double, double u) {
        // eight hops on one foot and the other: the free one put out on its heel, brought back on its toe before the shin, kicked
        // out ahead, and down to take the weight; a fist on the hip, the other arm up
        const double v = mod(u * 2, 1), m = u < 0.5 ? 1 : -1, b = mod(v * 4, 1), air = clamp((b - 0.35) / 0.5, 0, 1), hop = 4 * air * (1 - air);
        const double give = b < 0.35 ? sin(((b + 0.15) / 0.5) * PI) : b > 0.85 ? sin(((b - 0.85) / 0.5) * PI) : 0, over = smoothstep(0.76, 1.12, v), was = 1 - smoothstep(-0.24, 0.12, v);
        const double w = m * (1 - 2 * over * (v > 0.5 ? 1 : 0) - 2 * was * (v < 0.5 ? 1 : 0));
        const double heel = pulse(v, 0.04, 0.14, 0.24, 0.32), toe = pulse(v, 0.28, 0.38, 0.5, 0.58), kick = pulse(v, 0.56, 0.68, 0.76, 0.9);
        const Hand stood = m > 0 ? L : R, free = m > 0 ? R : L;
        p.hips(0.08 * w, -0.075 + 0.056 * hop - 0.03 * give, 0, 1 - 4 * kick, 6 * m * (heel - toe), 2 * w);
        p.spine(-4 + 3 * hop, -7 * m * (heel - toe), -4 * w);
        p.head(-3, 8 * m * heel - 6 * m * toe, -3 * w);
        const double y = 0.056 * hop;
        p.foot(stood, {.x = 0.005 * m, .y = y, .z = 0, .pitch = 26 * hop, .yaw = 16});
        p.foot(free, {.x = -m * (0.03 + 0.12 * heel - 0.17 * toe), .y = y * 0.6 + 0.02 + 0.05 * (heel + toe) + 0.2 * kick - 0.03 * heel, .z = 0.05 + 0.27 * heel + 0.13 * toe + 0.34 * kick, .pitch = -26 * heel + 52 * toe + 28 * kick, .yaw = 16 + 14 * heel, .free = max(kick, toe)});
        // the arm on the side that hops is up
        const double c = 0.5 + 0.5 * w;
        const ArmPose hip = rest({.shrug = 3, .wrist = V3{30, 0, 0}}), high{.raise = 52, .fwd = 16, .twist = 30, .elbow = 48, .shrug = 8};
        for (Hand side : {L, R}) {
          const double k = side == L ? c : 1 - c;
          p.arm(side, mixArm(hip, high, k));
          p.reach(side, {.at = {0.2, 0.02, 0.02}, .space = "hips", .elbow = {1, -0.2, -0.7}, .mix = 1 - smoothstep(0.1, 0.7, k)});
          p.fingers(side, lerp(0.75, 0.2, k));
        }
      }};

    d["Auction"] = {.label = "Hold an auction", .group = "Talk", .duration = 5.4, .loop = true,
      .fn = [] {
        const auto [calls, up, falls] = COMPANY.Auction;
        const auto look = looks(5.4, {{0.35, 34, -4}, {1.95, -32, -4}, {3.2, 4, 0}, {4.1, 0, -6}, {4.8, 8, 0}});
        return [=, calls = calls, up = up, falls = falls](Pose& p, double t, double u) {
          // over the block: an open hand to a bid on the left, the gavel pointed at one on the right, once more to them all with
          // the gavel up; and down it comes. The word goes with every hand
          const double K = p.size, b = breath(u, 2), a = pulse(t, 0.2, calls[0], 1.3, 1.9), c = pulse(t, 1.8, calls[1], 2.8, 3.3), e = pulse(t, 3.1, up, falls - 0.14, falls), hit = pulse(t, falls - 0.14, falls, falls + 0.12, falls + 0.5), beat = 0.5 * sin(t * TAU * 1.6);
          stand(p);
          p.hips(0.05 * (a - c), -0.035 - 0.02 * hit, 0.02 * (a + c) + 0.03 * hit, 4 * max(a, c) + 6 * hit, 10 * a - 10 * c, 0);
          p.spine(4 + 5 * max(a, c) + 9 * hit - 6 * e - b, 8 * a - 10 * c + 6 * e, 0);
          p.head(-3 - 4 * e + 4 * hit + 1.5 * beat, 0, 0);
          lookWith(p, look(u), 0.2, 0.05);
          // the left hand on the desk but when it takes a bid; the right one with the gavel over its block
          p.arm(L, mixArm(REST, {.raise = -8, .fwd = 26, .twist = 62, .elbow = 28 + 6 * beat, .shrug = 4, .wrist = {10, 0, 0}}, a));
          p.reach(L, {.at = {0.25, 1.09, 0.33}, .space = "world", .elbow = {1, -0.2, -0.5}, .roll = -80, .mix = 1 - a});
          p.fingers(L, 0.18);
          const V3 wait{BLOCK[0] - 0.07, BLOCK[1] + 0.17, BLOCK[2] - 0.12}, high{BLOCK[0] - 0.08, BLOCK[1] + 0.52, BLOCK[2] - 0.12}, down{BLOCK[0] - 0.02, BLOCK[1] + 0.052, BLOCK[2] - 0.165}, out{BLOCK[0] - 0.32, BLOCK[1] + 0.3, BLOCK[2] + 0.04};
          const V3 P = mix3(mix3(mix3(wait, out, c), high, e), down, hit);
          const double lift = max(c * 0.4, e);
          p.arm(R, rest({.shrug = 3 + 8 * e}));
          p.reach(R, {.at = at(R, P, K), .space = "world", .point = "grip", .elbow = {0.9, -0.7, -0.4}});
          p.grip(R, {.up = mix3(mix3({0.1, 0.62, 0.8}, {0.05, 0.98, -0.1}, lift), {0.12, 0.05, 1}, hit), .fwd = mix3({0.1, -0.8, 0.62}, {0, -0.1, 1}, lift * (1 - hit))});
          p.fingers(R, 0.92);
          p.foot(L, {.x = 0.09, .z = 0.06, .pitch = 6 * c, .yaw = 14});
          p.foot(R, {.x = -0.09, .z = -0.05, .pitch = 8 * a, .yaw = 20});
        };
      }()};

    d["CarryBody"] = {.label = "Carry someone over the shoulder", .group = "Act", .duration = 4, .loop = true,
      .fn = [] {
        const auto look = looks(4, {{0.7, 12, 2}, {2.3, -4, -2}, {3.2, 2, 0}});
        return [=](Pose& p, double, double u) {
          // somebody's weight over the right shoulder, their legs before the chest and the arm round them, hugged in at the
          // thighs; bowed under it and off to the other side, the feet apart, the left arm out a little against it
          const double b = breath(u, 2), s = sin(TAU * u);
          stand(p);
          p.hips(0.035 + 0.006 * s, -0.055 - 0.005 * b, -0.045, 9, 0, 1);
          p.spine(9 - 1.2 * b, 5, -5 - 0.6 * s);
          p.head(-13 + 0.8 * b, 6, -7);
          p.arm(L, rest({.raise = -52 + 2 * b, .swing = 10 + 2 * s, .elbow = 34}));
          p.arm(R, rest({.shrug = 7 + b}));
          p.reach(R, {.at = {0.225, 0.07, 0.315}, .space = "chest", .elbow = {1, 0.2, -0.45}, .roll = 0});
          p.fingers(R, 0.45).fingers(L, 0.5);
          p.foot(L, {.x = 0.1, .z = 0.05, .yaw = 20});
          p.foot(R, {.x = -0.08, .z = -0.06, .yaw = 22});
          lookWith(p, look(u), 0.15, 0);
        };
      }(),
      .body = 0};

    d["CarriedBody"] = {.label = "Carried over a shoulder", .group = "Act", .duration = 4, .loop = true,
      .fn = [](Pose& p, double, double u) {
        // face down over somebody's right shoulder, seen from their own side: the belly on it, the legs down their chest, the
        // trunk down their back with the arms and the head hanging, all of it limp and going a little with each of their breaths
        const double b = breath(u, 2), s = sin(TAU * u - 0.5);
        const V3 hips{0.185, 0.61 + 0.004 * b, 0.258};
        p.hips(hips[0], hips[1], hips[2], 60, 0, 1 * s);
        p.spine(52 + 1.5 * b, 0, 1.5 * s);
        p.head(14 + b, 12, 4 * s);
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = -4, .wrist = V3{12, 0, 0}}));
          p.reach(side, {.at = {g * 0.17 + 0.13, 0.83 + 0.004 * b, 0.75 + 0.012 * sin(TAU * u - 1 - 0.3 * g)}, .space = "world", .elbow = {0.6, 0, 0.6}, .roll = 20});
          p.fingers(side, 0.35);
          FootPose f = legFrom(side, {.y = hips[1], .z = hips[2], .pitch = 0}, {.down = 0.95 + 0.012 * g, .fwd = -0.05 - 0.02 * g + 0.012 * sin(TAU * u - 0.8), .pitch = 44});
          f.x = hips[0] + (g > 0 ? -0.065 : 0.01);
          p.foot(side, f);
        }
      },
      .body = 0};

    d["Dress"] = {.label = "Pull on a shirt", .group = "Act", .duration = 4, .loop = false,
      .fn = [] {
        // the shirt gathered up before the belly, both arms up through it, the head ducked in and out at the neck of it; pulled
        // down by the hem with a tug to each side, the collar set straight, and a roll of the shoulders to settle it
        const auto [up, on, tug, set] = COMPANY.Dress;
        const Curve X = curve({{0, 0.2}, {0.42, 0.09}, {up - 0.35, 0.1}, {up, 0.19}, {on, 0.23}, {tug - 0.2, 0.19}, {tug + 0.4, 0.2}, {set, 0.1}, {set + 0.4, 0.115}, {4, 0.2}});
        const Curve Y = curve({{0, -0.3}, {0.42, -0.16}, {0.6, -0.17}, {up, 0.56}, {up + 0.16, 0.55}, {on, 0.2}, {tug, -0.29}, {tug + 0.12, -0.26}, {tug + 0.24, -0.31}, {tug + 0.36, -0.27}, {tug + 0.5, -0.3}, {set, 0.16}, {set + 0.4, 0.12}, {4, -0.3}});
        const Curve Z = curve({{0, 0.1}, {0.42, 0.3}, {0.62, 0.32}, {up - 0.2, 0.3}, {up, 0.1}, {on, 0.17}, {tug, 0.13}, {tug + 0.5, 0.15}, {set, 0.19}, {set + 0.4, 0.18}, {4, 0.12}});
        return [=, up = up, on = on, tug = tug, set = set](Pose& p, double t) {
          stand(p);
          const double mix = pulse(t, 0.02, 0.38, 3.35, 3.9), high = pulse(t, 0.6, up, up + 0.2, on + 0.25), duck = pulse(t, up - 0.25, up + 0.12, on - 0.12, on + 0.12), side = pulse(t, tug - 0.1, tug, tug + 0.1, tug + 0.24) - pulse(t, tug + 0.14, tug + 0.24, tug + 0.34, tug + 0.5), roll = pulse(t, set + 0.45, set + 0.6, set + 0.7, set + 0.95);
          p.hips(0.02 * side, -0.03 - 0.03 * pulse(t, 0.3, 0.55, 0.7, 1) + 0.012 * high, -0.03 * high, 2 + 3 * pulse(t, 0.1, 0.5, 0.6, 0.9) - 4 * high, 6 * side, -2 * side);
          p.spine(8 * pulse(t, 0.1, 0.5, 0.65, 0.95) - 7 * high + 6 * pulse(t, on + 0.1, tug, tug + 0.5, tug + 0.8) - 3 * roll, 6 * side, -5 * side);
          p.head(14 * pulse(t, 0.05, 0.4, 0.55, 0.8) + 26 * duck + 14 * pulse(t, on + 0.15, tug, tug + 0.4, tug + 0.7) - 6 * pulse(t, on, on + 0.14, on + 0.2, on + 0.4) - 8 * pulse(t, tug + 0.6, set, set + 0.4, set + 0.8), 9 * side + 8 * roll, -5 * side);
          for (Hand s : {L, R}) {
            const double g = s == L ? 1 : -1, d = g * 0.02 * side;
            p.arm(s, rest({.shrug = 16 * high + 9 * roll, .wrist = V3{10 * mix, 0, 0}}));
            // (one arm goes up a little before the other)
            const double w = t - (g > 0 ? 0.05 * pulse(t, 0.6, 0.8, up, on) : 0);
            p.reach(s, {.at = {X(w), Y(w) + d, Z(w)}, .space = "chest", .elbow = mix3({0.9, -0.7, -0.3}, {1, 0.1, 0.35}, high), .roll = lerp(-20, 20, high), .mix = mix});
            p.fingers(s, lerp(0.35, 0.82, pulse(t, 0.3, 0.45, 3.1, 3.4)), 0.7);
          }
          p.foot(L, {.x = 0.06, .z = 0.02, .yaw = 16});
          p.foot(R, {.x = -0.06, .z = -0.02, .yaw = 16});
        };
      }()};

    d["MimeWall"] = {.label = "A wall that is not there", .group = "Feel", .duration = 5.6, .loop = true,
      .fn = [] {
        // flat hands on nothing: one lifted, moved along and laid on again, and the other after it, up and across and down, the
        // body leaning after them; what has been touched stays where it was, so a hand on the wall never moves
        const PerHand<List<V3>> spots{
          .L = {{0, 0.17, 0.1}, {0.24, 0.27, 0.3}, {0.5, 0.33, 0.05}, {0.76, 0.17, 0.1}},
          .R = {{0.12, 0.09, 0.3}, {0.37, 0.12, 0.02}, {0.62, 0.22, 0.16}, {0.88, 0.17, 0.06}},
        };
        const double MOVE = 0.085, Z = 0.45;
        struct Laid { V3 at; double off; };
        const auto hand = [=](Hand side, double u) -> Laid {
          const List<V3>& s = spots[side];
          const int n = int(s.size());
          int i = n - 1;
          for (int k = 0; k < n; k++) if (u >= s[k][0]) i = k;
          const V3 &was = s[(i + n - 1) % n], &now = s[i];
          const double k = clamp((u - now[0] + (u < s[0][0] ? 1 : 0)) / MOVE, 0, 1), g = smoothstep(0, 1, k);
          return {{lerp(was[1], now[1], g), lerp(was[2], now[2], g), Z}, hopOver(k, 1)};
        };
        return [=](Pose& p, double, double u) {
          const double a = u * TAU;
          const Laid l = hand(L, u), r = hand(R, u);
          const double x = (l.at[0] - r.at[0]) / 2, y = (l.at[1] + r.at[1]) / 2 - 0.12;
          p.hips(0.32 * x, -0.09 + 0.22 * min(0, y), -0.02 + 0.01 * sin(a), 3, 10 * x, 0);
          p.spine(4, 8 * x, -14 * x);
          p.head(-2 - 26 * y, 50 * x + 8 * (l.off - r.off), 6 * x);
          for (Hand side : {L, R}) {
            const Laid& h = side == L ? l : r;
            const double g = side == L ? 1 : -1;
            p.arm(side, rest({.shrug = 4 + 20 * max(0, h.at[1]), .wrist = V3{-42 - 14 * h.off, -28, -8}}));
            p.reach(side, {.at = {h.at[0] + 0.005 * g, 1.27 + h.at[1], h.at[2] - 0.075 * h.off - 0.055}, .space = "world", .elbow = {0.8, -0.9, 0}, .roll = -82});
            p.fingers(side, 0.02 + 0.3 * h.off);
          }
          p.foot(L, {.x = 0.13, .z = 0.02, .pitch = 10 * max(0, -x), .yaw = 16});
          p.foot(R, {.x = -0.13, .z = -0.02, .pitch = 10 * max(0, x), .yaw = 18});
        };
      }()};

    d["Fold"] = {.label = "Fold the linen", .group = "Work", .duration = 4.2, .loop = false,
      .fn = [](Pose& p, double t) {
        const auto [take, over, nr, up, pat] = F;
        const double W = props::LINEN.wide / 2, D = props::LINEN.deep / 2;
        // the left edge lifted and laid over to the right; then both hands to the near edge, and that over to the far one; a pat
        const double K = p.size, dy = max(0, (K - 0.963) / 0.11), one = left(t) * 180 * DEG, two = near(t) * 180 * DEG;
        const double l1 = pulse(t, 0.05, take - 0.06, over + 0.02, over + 0.34), n = pulse(t, over + 0.3, nr - 0.04, up + 0.04, up + 0.26), e = pulse(t, 0, 0.45, 3.6, 4.15), far = n * near(t) + pulse(t, up, pat, pat + 0.2, 3.95), flat = pulse(t, up + 0.12, pat - 0.06, pat + 0.2, 4.0);
        stand(p);
        p.hips(-0.02 * l1 * left(t), -0.03 - 0.02 * e - 0.05 * dy * e, -0.05 * e - 0.05 * far, 6 * e + 12 * far, 8 * l1 * (0.6 - 1.4 * left(t)), 0);
        p.spine(12 * e + 12 * far, 10 * l1 * (0.6 - 1.4 * left(t)), 0);
        p.head(12 * e - 6 * far, 8 * l1 * (0.5 - left(t)), 0);
        const auto on = [&](Hand side, const V3& P) { return at(side, {TABLE[0] + P[0], TABLE[1] + P[1], TABLE[2] + P[2]}, K); };
        // the left hand with the edge round the fold, a little inside of it
        const V3 edge{(W - 0.02) * cos(one), 0.018 + (W - 0.02) * sin(one), -0.05};
        for (Hand side : {L, R}) {
          const double g = side == L ? 1 : -1;
          p.arm(side, rest({.shrug = 2}));
          const V3 hem{-W / 2 + g * 0.08, 0.024 + (D - 0.015) * sin(two), -(D - 0.015) * cos(two)}, palm{-W / 2 + g * 0.08, 0.075, D * 0.45};
          // (the right hand keeps the cloth where it is meanwhile)
          const V3 first = side == L ? edge : V3{-W * 0.62, 0.05, -0.1};
          const double hold = side == L ? l1 : pulse(t, 0.05, take - 0.1, over - 0.3, over + 0.05), turn = side == L ? one : 0;
          p.reachOver(side, {.at = on(side, first), .space = "world", .point = side == L ? "pinch" : "grip", .elbow = {1, 0.1, -0.5}, .roll = side == L ? lerp(-70, 10, min(1, turn / 2)) : -80, .mix = hold});
          p.reachOver(side, {.at = on(side, hem), .space = "world", .point = "pinch", .elbow = {1, 0, -0.6}, .roll = -64, .mix = n});
          p.reachOver(side, {.at = on(side, palm), .space = "world", .point = "grip", .elbow = {1, 0.1, -0.6}, .roll = -84, .mix = flat});
          p.fingers(side, lerp(lerp(0.42, side == L ? 0.5 : 0.1, hold), 0.5, n) * (1 - 0.8 * flat));
        }
        p.foot(L, {.x = 0.06, .z = 0.03, .yaw = 14});
        p.foot(R, {.x = -0.08, .z = -0.03, .yaw = 18});
      }};

    d["Shear"] = {.label = "Shear a sheep", .group = "Work", .duration = 2.6, .loop = true,
      .fn = [] {
        // bent over a sheep that is sat up between the knees: the left hand draws the fleece off tight ahead of the blades, and
        // these go up under it in short bites, four to a stroke, and are brought down for the next
        const Curve along = curve({{0, 0}, {0.16, 0.3}, {0.32, 0.55}, {0.48, 0.78}, {0.64, 1}, {0.8, 0.6}, {0.92, 0.05}}, true);
        return [=](Pose& p, double, double u) {
          const double K = p.size, dy = clamp((K - 0.963) / 0.11, -2, 1.5), k = clamp(along(u), 0, 1), cutting = 1 - smoothstep(0.62, 0.7, u) + smoothstep(0.94, 1, u), bite = 0.5 - 0.5 * cos(u * TAU * 6), a = u * TAU;
          p.hips(0.01 * sin(a), -0.2 - 0.045 * dy, -0.2, 46, -4 + 3 * sin(a), 0);
          p.spine(30, 5 - 6 * k, 0);
          p.head(-6, -4 + 3 * k, 0);
          const V3 S{FLEECE[0] - 0.14 + 0.13 * k, FLEECE[1] - 0.12 + 0.2 * k, FLEECE[2] - 0.05 - 0.05 * (1 - cutting)};
          p.arm(R, REST);
          p.reach(R, {.at = at(R, S, K), .space = "world", .point = "grip", .elbow = {1, 0.3, -0.5}});
          p.grip(R, {.up = {0.52, 0.72, 0.42}, .fwd = {0.6, -0.65, 0.3}});
          p.fingers(R, 0.72 + 0.24 * bite * cutting);
          p.arm(L, REST);
          p.reach(L, {.at = at(L, {FLEECE[0] + 0.1 + 0.02 * k, FLEECE[1] + 0.12 + 0.05 * k, FLEECE[2] - 0.01}, K), .space = "world", .point = "grip", .elbow = {1, 0.2, -0.5}, .roll = -70});
          p.fingers(L, 0.6 + 0.2 * k);
          p.foot(L, {.x = 0.17, .z = 0.1, .yaw = 16});
          p.foot(R, {.x = -0.17, .z = 0.0, .yaw = 20});
        };
      }()};
    return d;
  }();
  return all;
}

const Named<List<GunWork>>& COMPANY_PARTS() {
  static const Named<List<GunWork>> all = {
    {"Fold", {
      {.prop = "linen", .part = "leftfar", .keys = turning(left, F.take, F.over)},
      {.prop = "linen", .part = "leftnear", .keys = turning(left, F.take, F.over), .gone = {{F.near, 99}}},
      {.prop = "linen", .part = "near", .gone = {{F.near, 99}}},
      {.prop = "linen", .part = "flap", .keys = turning(near, F.near, F.up), .gone = {{0, F.near}}},
    }},
  };
  return all;
}

const Named<List<ClipPlace>>& COMPANY_PLACES() {
  static const Named<List<ClipPlace>> all = {
    {"Fold", {{.thing = "table: the middle of the linen that is spread on it", .at = TABLE, .prop = "linen"}}},
    {"Auction", {{.thing = "desk: the block on it that the gavel comes down on, the desk itself 2 cm lower", .at = BLOCK}}},
    {"Shear", {{.thing = "the sheep, sat up between the knees with its back to them: its flank, where the shears go", .at = FLEECE}}},
    {"MimeWall", {{.thing = "the wall: the middle of where the hands go, flat on it; or a pane of glass", .at = {0, 1.39, 0.47}}}},
  };
  return all;
}

const Named<List<ClipMark>>& COMPANY_MARKS() {
  constexpr double B = WALTZ.beat;
  constexpr double on = COMPANY.Dress.on;
  static const Named<List<ClipMark>> all = {
    {"Waltz", inOrder(joined({m("step", LeftFoot, {0, 2 * B, 4 * B}), m("step", RightFoot, {B, 3 * B, 5 * B})}))},
    {"WaltzFollow", inOrder(joined({m("step", RightFoot, {0, 2 * B, 4 * B}), m("step", LeftFoot, {B, 3 * B, 5 * B})}))},
    {"RingDance", {{0.4, "step", LeftFoot}, {0.9, "step", RightFoot}, {1.4, "step", LeftFoot}, {2.0, "step", RightFoot}, {2.4, "step", RightFoot}, {2.9, "step", LeftFoot}, {3.4, "step", RightFoot}, {3.98, "step", LeftFoot}}},
    // (a hop on every beat, and the tap of the other foot's toe on the third)
    {"FolkDance", inOrder(joined({m("step", LeftFoot, {0, 0.4, 0.8, 1.2, 2.36}), m("step", RightFoot, {0.76, 1.6, 2, 2.4, 2.8})}))},
    {"Dress", {{0.42, "reach", LeftHand}, {0.42, "reach", RightHand}, {on, "stow", LeftHand}, {on, "stow", RightHand}, {3.25, "release", LeftHand}, {3.25, "release", RightHand}}},
    {"Auction", {{COMPANY.Auction.falls, "strike", RightHand}}},
    {"Fold", {{F.take, "take", LeftHand}, {F.over, "release", LeftHand}, {F.near, "take", RightHand}, {F.up, "release", RightHand}}},
  };
  return all;
}

}  // namespace fx::anim
