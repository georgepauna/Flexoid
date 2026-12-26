#include "strikes.h"

#include "../core/math.h"
#include "story.h"

#include <array>

namespace fx::anim {
namespace blows {

Moved from(const Struck& s, double elbow) {
  return {
    .blow = {.hips = {{0, 0, -0.036, 0, 1, 0}}, .trunk = {{0, 2, 0, 1}}, .arm = {{0, s.fist, s.blade, s.edge, s.elbow}}, .free = {{0, -68, -5, elbow, -8, 0}}, .heels = {{0, 0, 0}}},
    .feet = {.L = {0.06, 0.02, 18}, .R = {-0.06, -0.02, 14}},
  };
}

namespace {
PerHand<V3> feetAfter(const Moved& m) {
  PerHand<V3> feet = m.feet;
  for (const Blow::Step& s : m.blow.steps) feet[s.side] = {s.x, s.z, s.yaw};
  return feet;
}
/** The last moment of a list at 0, and what comes after it. */
template <class T> List<T> at0(const List<T>& list, const List<T>& next) {
  T first = list.back();
  first[0] = 0;
  List<T> out{first};
  out.insert(out.end(), next.begin(), next.end());
  return out;
}
}  // namespace

Moved next(const Moved& before, const Blow& b) {
  const Blow& a = before.blow;
  // (where the elbow points is said once and holds until it is said again)
  Station first = a.arm.back();
  for (auto s = a.arm.rbegin(); s != a.arm.rend(); ++s) if (s->elbow) { first.elbow = s->elbow; break; }
  first.t = 0;
  List<Station> arm{first};
  arm.insert(arm.end(), b.arm.begin(), b.arm.end());
  return {
    .blow = {.hips = at0(a.hips, b.hips), .trunk = at0(a.trunk, b.trunk), .arm = arm, .free = at0(a.free, b.free), .steps = b.steps, .heels = at0(a.heels, b.heels)},
    .feet = feetAfter(before),
  };
}

PoseFn fights(const Moved& m, Fn<void(Pose&, const Struck&, double)> held) {
  using Line = Fn<double(double)>;
  const auto line = [](const auto& list, int i) -> Line {
    List<V2> keys;
    for (const auto& k : list) keys.push_back({k[0], k[i]});
    return through(keys);
  };
  std::array<Line, 5> hips, free;
  for (int i = 0; i < 5; i++) hips[i] = line(m.blow.hips, i + 1), free[i] = line(m.blow.free, i + 1);
  std::array<Line, 3> trunk;
  for (int i = 0; i < 3; i++) trunk[i] = line(m.blow.trunk, i + 1);
  const PerHand<Line> heel{line(m.blow.heels, 1), line(m.blow.heels, 2)};
  return [=, arm = blow(m.blow.arm), steps = m.blow.steps, feet = m.feet](Pose& p, double t) {
    const double yaw = hips[4](t), turn = trunk[1](t), pitch = hips[3](t), bow = trunk[0](t), roll = trunk[2](t);
    p.hips(hips[0](t), hips[1](t), hips[2](t), pitch, yaw, 0);
    p.spine(bow, turn, roll);
    // the eyes stay on the one who is struck
    p.head(-0.5 * (pitch + bow), clamp(-(yaw + turn) * 0.86, -74, 74), -0.6 * roll);
    p.arm(L, {.raise = free[0](t), .swing = free[1](t), .twist = free[3](t), .elbow = free[2](t), .shrug = free[4](t)});
    p.arm(R, {.raise = -68, .swing = -5, .twist = -8, .elbow = 32});
    p.fingers(L, 0.6);
    held(p, arm(t), t);
    for (const Hand side : {L, R}) {
      double x = feet[side][0], z = feet[side][1], toes = feet[side][2], y = 0;
      for (const Blow::Step& s : steps) {
        if (s.side != side) continue;
        const double k = smoothstep(s.from, s.to, t);
        x = lerp(x, s.x, k), z = lerp(z, s.z, k), toes = lerp(toes, s.yaw, k), y += hopOver((t - s.from) / (s.to - s.from), 0.055);
      }
      p.foot(side, {.x = x, .y = y, .z = z, .pitch = heel[side](t), .yaw = toes});
    }
  };
}

}  // namespace blows

namespace {

using blows::fights;
using blows::from;
using blows::next;

/** What a blow has in the hands, and how. */
using Held = Fn<void(Pose&, const Struck&, double)>;
void oneHand(Pose& p, const Struck& b) { strikes(p, R, b), p.fingers(R, 1); }
const auto oneHanded = [](Pose& p, const Struck& b, double) { oneHand(p, b); };

// ---- one-handed: across, back across, and down ---------------------------------------------------------------------------------

const Moved& ACROSS() {
  static const Moved m = next(from(LOW_BLADE), {
    .hips = {{0.18, -0.02, -0.07, -0.05, 3, -26}, {0.38, 0.01, -0.13, 0.16, 7, 22}, {0.5, 0.015, -0.135, 0.19, 7, 30}, {0.76, 0.01, -0.115, 0.17, 6, 24}},
    .trunk = {{0.21, 1, -36, 3}, {0.41, 8, 20, -3}, {0.54, 9, 38, -5}, {0.76, 6, 34, -3}},
    .arm = {
      {0.11, {-0.41, -0.14, 0.02}, {-0.74, 0.45, 0.42}, {-0.2, -0.75, 0.6}, V3{-0.9, -0.6, -0.5}},
      {0.23, {-0.45, 0.13, -0.09}, {-0.42, 0.62, -0.66}, {-0.5, 0.35, 0.79}, V3{-0.9, -0.5, -0.5}},
      {0.33, {-0.35, 0.13, 0.38}, {-0.6, 0.75, 0.25}, {0.5, -0.05, 0.86}, V3{-0.8, -0.7, -0.1}},
      {0.4, {-0.02, 0, 0.62}, {-0.2, 0.45, 0.86}, {0.85, -0.45, 0.3}, V3{-0.3, -1, 0}},
      {0.48, {0.2, -0.09, 0.55}, {0.42, 0.1, 0.9}, {0.8, -0.5, -0.32}},
      {0.6, {0.34, -0.06, 0.36}, {0.62, 0.45, 0.64}, {0.74, -0.2, -0.62}, V3{-0.3, -1, 0.3}},
      {0.76, {0.33, 0.02, 0.24}, {0.32, 0.86, -0.4}, {0.86, -0.1, 0.5}},
    },
    .free = {{0.2, -46, 26, 58, 0, 4}, {0.44, -44, -34, 48, 0, 2}, {0.56, -42, -48, 50, 0, 2}, {0.76, -46, -40, 52, 0, 2}},
    .steps = {{L, 0.18, 0.39, 0.07, 0.44, 6}},
    .heels = {{0.24, 0, 4}, {0.42, 0, 36}, {0.76, 0, 30}},
  });
  return m;
}
// (a blow with the back of the hand to the front: the elbow goes first, and the forearm swings round after it with the blade behind)
const Moved& BACK() {
  static const Moved m = next(ACROSS(), {
    .hips = {{0.12, 0.02, -0.12, 0.14, 6, 28}, {0.3, -0.01, -0.12, 0.2, 6, -8}, {0.44, -0.035, -0.115, 0.2, 5, -26}, {0.72, -0.03, -0.1, 0.17, 4, -24}},
    .trunk = {{0.13, 7, 40, -5}, {0.32, 7, 2, 2}, {0.47, 5, -36, 5}, {0.72, 1, -36, 4}},
    .arm = {
      {0.13, {0.34, 0.1, 0.16}, {0.4, 0.52, -0.76}, {0.88, -0.1, 0.42}, V3{-0.2, -1, 0.5}},
      {0.22, {0.22, 0.09, 0.42}, {0.62, 0.72, -0.05}, {0.3, -0.2, 0.93}, V3{0.3, -1, 0.5}},
      {0.31, {-0.24, 0.05, 0.57}, {0.5, 0.26, 0.83}, {-0.85, -0.1, 0.5}, V3{0.3, -1, 0.1}},
      {0.38, {-0.52, 0.03, 0.39}, {-0.02, 0.28, 0.96}, {-0.99, -0.1, 0}, V3{0, -1, -0.1}},
      {0.48, {-0.63, 0.05, 0.12}, {-0.62, 0.42, 0.66}, {-0.75, -0.05, -0.66}, V3{-0.3, -1, -0.3}},
      {0.6, {-0.54, 0.15, 0.04}, {-0.4, 0.9, 0.12}, {-0.88, -0.32, 0.36}, V3{-0.6, -0.9, -0.35}},
      {0.72, {-0.42, 0.22, 0.0}, {-0.2, 0.84, -0.5}, {-0.1, 0.45, 0.88}, V3{-0.8, -0.7, -0.35}},
    },
    .free = {{0.13, -46, -46, 54, 0, 2}, {0.36, -50, 14, 56, 0, 3}, {0.5, -48, 30, 60, 0, 4}, {0.72, -46, 30, 58, 0, 4}},
    .steps = {{R, 0.12, 0.31, -0.13, 0.06, 32}},
    .heels = {{0.12, 0, 36}, {0.31, 0, 6}, {0.44, 14, 0}, {0.72, 8, 0}},
  });
  return m;
}
const Moved& DOWN() {
  static const Moved m = next(BACK(), {
    .hips = {{0.14, -0.022, -0.075, 0.115, 1, -26}, {0.3, 0, -0.13, 0.24, 9, 10}, {0.42, 0.01, -0.16, 0.3, 12, 22}, {0.6, 0.01, -0.15, 0.29, 11, 18}, {0.86, 0, -0.07, 0.1, 4, 4}, {1.1, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.13, -3, -38, 5}, {0.33, 12, 14, -3}, {0.46, 17, 30, -5}, {0.62, 15, 26, -4}, {1.1, 2, 0, 1}},
    .arm = {
      {0.13, {-0.4, 0.33, -0.13}, {-0.14, 0.42, -0.9}, {0, 0.9, 0.42}},
      {0.24, {-0.27, 0.41, 0.24}, {-0.05, 0.98, -0.12}, {0.1, 0.12, 0.99}, V3{-0.8, -0.6, -0.2}},
      {0.32, {-0.03, 0.08, 0.7}, {0.2, 0.56, 0.8}, {0.22, -0.82, 0.52}, V3{-0.6, -0.9, -0.2}},
      {0.4, {0.15, -0.14, 0.62}, {0.56, 0.14, 0.81}, {0.24, -0.96, -0.02}},
      {0.56, {0.26, -0.27, 0.42}, {0.8, -0.1, 0.59}, {0.05, -0.97, -0.24}},
      {0.82, {0, -0.36, 0.34}, {0.36, -0.2, 0.91}, {0, -0.96, -0.26}},
      {1.1, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow},
    },
    .free = {{0.13, -36, 42, 60, 0, 6}, {0.36, -40, -30, 40, 0, 2}, {0.5, -40, -50, 40, 0, 2}, {1.1, -68, -5, 26, -8, 0}},
    .steps = {{L, 0.12, 0.31, 0.07, 0.52, 6}, {L, 0.6, 0.84, 0.06, 0.02, 18}, {R, 0.84, 1.02, -0.06, -0.02, 14}},
    .heels = {{0.12, 0, 4}, {0.34, 0, 30}, {0.58, 0, 26}, {0.8, 0, 0}},
  });
  return m;
}

// ---- in both hands: round, back round, and down ----------------------------------------------------------------------------------

/** Both fists on a haft, the other one a fist's breadth nearer its end; its elbow is out to its side and down. */
void twoHands(Pose& p, const Struck& b, double) {
  const double l = SECOND / p.size;
  Struck second = b;
  for (int i = 0; i < 3; i++) second.fist[i] = b.fist[i] - l * b.blade[i];
  second.elbow = {0.6, -1, 0};
  strikes(p, R, b);
  strikes(p, L, second);
  p.fingers(both, 1);
}

// (`free` is left out where the arm has a hand on the thing: nothing to say of it)
const Moved& ROUND() {
  static const Moved m = next(from(SHOULDERED), {
    .hips = {{0.24, -0.02, -0.07, -0.07, 1, -26}, {0.32, -0.02, -0.08, -0.06, 2, -26}, {0.52, 0.01, -0.13, 0.16, 7, 18}, {0.68, 0.02, -0.14, 0.2, 8, 32}, {0.98, 0.015, -0.115, 0.17, 6, 28}},
    .trunk = {{0.27, -4, -36, 3}, {0.36, -3, -34, 3}, {0.54, 9, 14, -3}, {0.72, 11, 40, -5}, {0.98, 6, 38, -3}},
    .arm = {
      {0.28, {-0.2, 0.1, 0.17}, {-0.38, 0.5, -0.78}, {-0.35, 0.7, 0.62}, V3{-1, -0.6, -0.3}},
      {0.4, {-0.2, 0.1, 0.32}, {-0.82, 0.42, -0.38}, {-0.2, 0.3, 0.93}, V3{-1, -0.6, -0.2}},
      {0.47, {-0.12, 0.05, 0.47}, {-0.78, 0.36, 0.5}, {0.5, -0.25, 0.83}, V3{-1, -0.7, 0}},
      {0.53, {0.02, -0.01, 0.52}, {-0.2, 0.26, 0.94}, {0.9, -0.4, 0.2}, V3{-0.9, -0.8, 0}},
      {0.61, {0.17, -0.06, 0.45}, {0.5, 0.16, 0.85}, {0.8, -0.4, -0.4}},
      {0.74, {0.24, -0.02, 0.31}, {0.86, 0.44, 0.26}, {0.35, -0.3, -0.88}, V3{-0.4, -1, 0.3}},
      {0.98, {0.2, 0.08, 0.26}, {0.52, 0.72, -0.46}, {0.2, 0.4, 0.88}},
    },
    .steps = {{L, 0.26, 0.5, 0.08, 0.46, 8}},
    .heels = {{0.3, 0, 4}, {0.56, 0, 38}, {0.98, 0, 30}},
  });
  return m;
}
const Moved& ROUND_BACK() {
  static const Moved m = next(ROUND(), {
    .hips = {{0.14, 0.03, -0.12, 0.13, 5, 32}, {0.24, 0.03, -0.13, 0.15, 6, 26}, {0.42, -0.01, -0.13, 0.2, 7, -10}, {0.6, -0.04, -0.125, 0.2, 5, -28}, {0.94, -0.035, -0.1, 0.16, 3, -26}},
    .trunk = {{0.17, 3, 42, -4}, {0.27, 5, 34, -3}, {0.44, 9, -4, 2}, {0.62, 7, -38, 5}, {0.94, 0, -36, 3}},
    .arm = {
      {0.16, {0.2, 0.12, 0.2}, {0.42, 0.55, -0.72}, {0.5, 0.45, 0.74}, V3{-0.2, -1, 0.4}},
      {0.28, {0.17, 0.09, 0.36}, {0.86, 0.42, -0.28}, {0.3, 0.05, 0.95}, V3{-0.2, -1, 0.3}},
      {0.35, {0.08, 0.05, 0.48}, {0.8, 0.34, 0.5}, {-0.5, -0.1, 0.86}, V3{-0.3, -1, 0.1}},
      {0.42, {-0.08, 0, 0.5}, {0.2, 0.26, 0.94}, {-0.95, -0.2, 0.25}, V3{-0.6, -1, 0}},
      {0.5, {-0.2, -0.04, 0.4}, {-0.5, 0.18, 0.84}, {-0.85, -0.2, -0.48}, V3{-0.9, -0.8, -0.2}},
      {0.64, {-0.25, 0.02, 0.26}, {-0.84, 0.5, 0.2}, {-0.4, -0.3, -0.86}, V3{-1, -0.7, -0.3}},
      {0.94, {-0.2, 0.12, 0.2}, {-0.34, 0.7, -0.62}, {-0.2, 0.6, 0.77}},
    },
    .steps = {{R, 0.16, 0.4, -0.14, 0.08, 34}},
    .heels = {{0.16, 0, 34}, {0.4, 0, 6}, {0.6, 16, 0}, {0.94, 8, 0}},
  });
  return m;
}
const Moved& ROUND_DOWN() {
  static const Moved m = next(ROUND_BACK(), {
    .hips = {{0.2, -0.03, -0.05, 0.09, -2, -20}, {0.32, -0.02, -0.05, 0.12, 0, -12}, {0.5, 0, -0.16, 0.26, 12, 8}, {0.64, 0.01, -0.2, 0.31, 16, 12}, {0.86, 0.01, -0.18, 0.29, 14, 10}, {1.16, 0, -0.07, 0.08, 4, 2}, {1.45, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.22, -10, -20, 3}, {0.34, -9, -12, 2}, {0.52, 16, 6, 0}, {0.66, 25, 10, -1}, {0.88, 21, 8, -1}, {1.2, 5, -2, 1}, {1.45, 2, 0, 1}},
    .arm = {
      {0.22, {-0.1, 0.4, 0.14}, {-0.12, 0.5, -0.86}, {0, 0.86, 0.5}, V3{-1, -0.2, -0.1}},
      {0.34, {-0.06, 0.42, 0.24}, {-0.04, 0.72, -0.7}, {0, 0.7, 0.72}, V3{-1, -0.2, 0}},
      {0.44, {-0.01, 0.22, 0.5}, {0, 0.86, 0.5}, {0.02, -0.5, 0.86}, V3{-1, -0.5, 0}},
      {0.52, {-0.02, -0.1, 0.54}, {-0.02, 0.5, 0.87}, {0.02, -0.87, 0.5}, V3{-0.9, -0.8, 0}},
      {0.62, {-0.02, -0.33, 0.38}, {0, 0.06, 1}, {0, -1, 0.06}},
      {0.86, {-0.02, -0.32, 0.37}, {0, 0.12, 0.99}, {0, -0.99, 0.12}},
      {1.18, {-0.06, -0.06, 0.38}, {-0.14, 0.9, 0.42}, {-0.02, -0.42, 0.9}, V3{-0.8, -1, -0.2}},
      {1.45, SHOULDERED.fist, SHOULDERED.blade, SHOULDERED.edge, SHOULDERED.elbow},
    },
    .steps = {{L, 0.26, 0.5, 0.09, 0.56, 6}, {L, 0.92, 1.18, 0.06, 0.02, 18}, {R, 1.16, 1.36, -0.06, -0.02, 14}},
    .heels = {{0.2, 0, 6}, {0.52, 0, 36}, {0.88, 0, 32}, {1.12, 0, 0}},
  });
  return m;
}

// ---- with a staff: its top round, its butt after it, and its top down ----------------------------------------------------------

/** How far up the shaft the lead fist is from the rear one, which has it a third of the way up. */
constexpr double APART = 0.46;
/** A staff in the rear fist and, as far as `lead` says, in the other one too: how far that has come to it. Where its elbow is goes with the shaft: out while it is up. */
template <class Lead> Held staff(const Lead& lead) {
  return [=](Pose& p, const Struck& b, double t) {
    const V3& d = b.blade;
    const double on = lead(t);
    strikes(p, R, b);
    V3 up;
    for (int i = 0; i < 3; i++) up[i] = b.fist[i] + APART * d[i];
    p.reachOver(L, {.at = up, .space = "body", .point = "grip", .along = d, .elbow = V3{0.7, -0.8, -0.3}, .mix = on});
    p.fingers(R, 1).fingers(L, lerp(0.55, 1, on));
  };
}

const Moved& SWEEP() {
  static const Moved m = next(from(UPRIGHT, 28), {
    .hips = {{0.2, -0.02, -0.08, -0.06, 2, -28}, {0.42, 0.01, -0.13, 0.15, 7, 12}, {0.56, 0.015, -0.135, 0.18, 7, 24}, {0.84, 0.01, -0.115, 0.16, 6, 20}},
    .trunk = {{0.23, -1, -34, 3}, {0.44, 8, 12, -2}, {0.6, 9, 32, -4}, {0.84, 6, 30, -3}},
    .arm = {
      {0.14, {-0.32, -0.12, 0.24}, {-0.16, 0.98, 0.02}, {-0.5, -0.05, 0.86}, V3{-0.7, -1, -0.4}},
      {0.27, {-0.29, -0.1, 0.12}, {-0.42, 0.88, 0.16}, {0.1, -0.1, 0.98}, V3{-0.7, -0.8, -0.6}},
      {0.36, {-0.27, -0.09, 0.14}, {-0.56, 0.44, 0.7}, {0.7, -0.2, 0.66}, V3{-0.7, -0.8, -0.6}},
      {0.43, {-0.22, -0.1, 0.18}, {-0.06, 0.2, 0.98}, {0.98, -0.1, 0.1}, V3{-0.8, -0.8, -0.5}},
      {0.52, {-0.16, -0.12, 0.22}, {0.44, 0.08, 0.89}, {0.88, -0.1, -0.44}},
      {0.64, {-0.12, -0.11, 0.24}, {0.72, 0.14, 0.68}, {0.68, -0.1, -0.72}},
      {0.84, {-0.12, -0.06, 0.26}, {0.86, 0.26, 0.44}, {0.46, -0.1, -0.88}},
    },
    .free = {{0.2, -40, 40, 60, 0, 2}},
    .steps = {{L, 0.2, 0.41, 0.07, 0.44, 8}},
    .heels = {{0.26, 0, 4}, {0.46, 0, 34}, {0.84, 0, 28}},
  });
  return m;
}
const Moved& BUTT() {
  static const Moved m = next(SWEEP(), {
    .hips = {{0.12, 0.02, -0.13, 0.13, 5, 14}, {0.34, 0.02, -0.14, 0.2, 7, 36}, {0.46, 0.02, -0.135, 0.21, 7, 42}, {0.74, 0.015, -0.11, 0.16, 5, 34}},
    .trunk = {{0.14, 6, 18, -2}, {0.36, 9, 34, -4}, {0.5, 9, 42, -4}, {0.74, 5, 34, -3}},
    .arm = {
      {0.13, {-0.18, -0.06, 0.24}, {0.94, 0.28, 0.18}, {0.2, -0.1, -0.97}, V3{-1, -0.5, -0.3}},
      {0.25, {-0.14, 0, 0.36}, {0.86, 0.36, -0.36}, {-0.36, -0.1, -0.93}, V3{-1, -0.2, 0}},
      {0.34, {0, 0.02, 0.5}, {0.44, 0.34, -0.83}, {-0.86, -0.1, -0.5}, V3{-1, 0, 0}},
      {0.44, {0.13, 0, 0.47}, {0.38, 0.36, -0.85}, {-0.97, 0.05, -0.2}, V3{-1, 0, 0}},
      {0.74, {0.08, 0.03, 0.42}, {0.46, 0.64, -0.61}, {-0.96, 0.2, 0.0}, V3{-1, -0.3, 0}},
    },
    .steps = {{R, 0.14, 0.33, -0.12, 0.14, 30}},
    .heels = {{0.12, 0, 28}, {0.33, 0, 20}, {0.74, 0, 12}},
  });
  return m;
}
const Moved& STAFF_DOWN() {
  static const Moved m = next(BUTT(), {
    .hips = {{0.18, 0, -0.06, 0.1, -1, 8}, {0.36, 0, -0.14, 0.25, 9, 2}, {0.5, 0, -0.165, 0.3, 12, 0}, {0.72, 0, -0.15, 0.28, 11, 0}, {1.02, 0, -0.07, 0.08, 4, 0}, {1.3, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.2, -7, 0, 0}, {0.38, 13, 0, 0}, {0.52, 18, 2, 0}, {0.74, 15, 0, 0}, {1.3, 2, 0, 1}},
    .arm = {
      {0.18, {-0.06, 0.13, 0.34}, {0.04, 0.98, -0.18}, {-0.6, 0.1, 0.8}, V3{-1, -0.6, -0.2}},
      {0.27, {-0.11, 0.17, 0.26}, {-0.02, 0.93, 0.36}, {0, -0.36, 0.93}, V3{-1, -0.6, -0.3}},
      {0.37, {-0.18, -0.12, 0.12}, {0.06, 0.34, 0.94}, {0, -0.94, 0.34}, V3{-0.7, -0.8, -0.6}},
      {0.48, {-0.18, -0.17, 0.12}, {0.1, 0.1, 0.99}, {0, -0.99, 0.1}},
      {0.72, {-0.18, -0.17, 0.12}, {0.1, 0.16, 0.98}, {0, -0.98, 0.16}},
      {1.0, {-0.3, -0.15, 0.26}, {0, 0.88, 0.47}, {-0.3, -0.45, 0.84}, V3{-0.6, -1, -0.4}},
      {1.3, UPRIGHT.fist, UPRIGHT.blade, UPRIGHT.edge, UPRIGHT.elbow},
    },
    .free = {{1.0, -50, 20, 50, 0, 1}, {1.3, -68, -5, 28, -8, 0}},
    .steps = {{L, 0.16, 0.36, 0.07, 0.58, 6}, {L, 0.78, 1.02, 0.06, 0.02, 18}, {R, 1.02, 1.22, -0.06, -0.02, 14}},
    .heels = {{0.18, 0, 10}, {0.38, 0, 32}, {0.74, 0, 28}, {1.0, 0, 0}},
  });
  return m;
}

// ---- a dagger, two of them, and a blade that turns one aside -------------------------------------------------------------------

/** The same for the other hand, as a glass shows it. */
List<Station> other(List<Station> list) {
  for (Station& s : list) {
    s.fist[0] = -s.fist[0], s.blade[0] = -s.blade[0], s.edge[0] = -s.edge[0];
    if (s.elbow) (*s.elbow)[0] = -(*s.elbow)[0];
  }
  return list;
}
void reversed(Pose& p, const Struck& b, double) { strikes(p, R, b, 1, true), p.fingers(R, 1); }

// (up beside the ear, and down with the weight of the body on it: the blade comes out of the fist past the little finger)
Moved REVERSED() {
  return next(from(LOW_REVERSED), {
    .hips = {{0.17, -0.02, -0.045, -0.028, 1, -20}, {0.38, 0.01, -0.12, 0.17, 9, 20}, {0.48, 0.015, -0.135, 0.2, 10, 28}, {0.62, 0.01, -0.12, 0.18, 9, 24}, {0.95, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.2, -6, -28, 5}, {0.38, 12, 16, -4}, {0.5, 17, 28, -6}, {0.64, 14, 24, -5}, {0.95, 2, 0, 1}},
    .arm = {
      {0.13, {-0.42, 0.02, 0.2}, {-0.2, -0.8, 0.5}, {0.1, 0.6, 0.8}, V3{-1, -0.5, -0.3}},
      {0.24, {-0.34, 0.33, 0.08}, {0.1, -0.5, 0.86}, {0, 0.86, 0.5}, V3{-1, -0.2, -0.2}},
      {0.32, {-0.2, 0.26, 0.42}, {0.08, -0.62, 0.78}, {0, 0.78, 0.62}, V3{-1, -0.2, 0}},
      {0.38, {-0.04, 0.02, 0.58}, {0.16, -0.92, 0.36}, {0.1, 0.36, 0.93}, V3{-0.9, -0.5, 0}},
      {0.48, {0.13, -0.2, 0.46}, {0.24, -0.96, 0.06}, {0.45, 0.1, 0.88}},
      {0.62, {0.12, -0.18, 0.42}, {0.2, -0.97, 0.04}, {0.4, 0.1, 0.9}},
      {0.95, LOW_REVERSED.fist, LOW_REVERSED.blade, LOW_REVERSED.edge, LOW_REVERSED.elbow},
    },
    .free = {{0.2, -48, 34, 56, 0, 4}, {0.4, -46, -34, 46, 0, 2}, {0.6, -48, -36, 46, 0, 2}, {0.95, -68, -5, 26, -8, 0}},
    .steps = {{L, 0.14, 0.35, 0.07, 0.42, 6}, {L, 0.64, 0.86, 0.06, 0.02, 18}},
    .heels = {{0.18, 0, 4}, {0.4, 0, 32}, {0.62, 0, 26}, {0.82, 0, 0}},
  });
}
/** The hand that takes hold of somebody from behind: over their shoulder, and pulls them onto the blade. */
Moved FROM_BEHIND() {
  return next(from(LOW_BLADE), {
    .hips = {{0.24, 0.01, -0.09, 0.02, 4, -20}, {0.42, 0.01, -0.09, 0.15, 5, 14}, {0.54, 0.01, -0.08, 0.16, 4, 18}, {0.78, 0.01, -0.085, 0.15, 5, 16}, {0.96, -0.06, -0.06, 0.03, 3, 4}, {1.1, -0.09, -0.045, -0.015, 2, 0}, {1.3, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.26, 8, -16, 2}, {0.44, 5, 14, -2}, {0.56, 2, 18, -3}, {0.8, 4, 16, -2}, {1.3, 2, 0, 1}},
    .arm = {
      {0.26, {-0.36, -0.3, -0.06}, {0.1, 0.3, 0.95}, {0, -0.95, 0.3}, V3{-0.5, -0.4, -1}},
      {0.34, {-0.3, -0.33, 0.12}, {0.08, 0.42, 0.9}, {0, -0.9, 0.42}, V3{-0.5, -0.6, -1}},
      {0.42, {-0.12, -0.24, 0.42}, {0.08, 0.6, 0.8}, {0, -0.8, 0.6}, V3{-0.6, -0.9, -0.5}},
      {0.54, {-0.08, -0.17, 0.46}, {0.08, 0.68, 0.73}, {0, -0.73, 0.68}},
      {0.78, {-0.09, -0.19, 0.45}, {0.08, 0.66, 0.75}, {0, -0.75, 0.66}},
      {0.92, {-0.26, -0.31, 0.14}, {0.05, 0.4, 0.92}, {0, -0.92, 0.4}, V3{-0.5, -0.6, -0.9}},
      {1.3, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow},
    },
    .steps = {{L, 0.08, 0.3, 0.08, 0.3, 8}, {L, 0.96, 1.2, 0.06, 0.02, 18}},
    .heels = {{0.24, 0, 10}, {0.44, 0, 24}, {0.8, 0, 20}, {1.04, 0, 0}},
  });
}
Held behind() {
  const Curve over = curve({{0, 0}, {0.26, 1}, {0.86, 1}, {1.12, 0}, {1.3, 0}}), pull = curve({{0, 0}, {0.3, 0}, {0.44, 1}, {0.8, 0.9}, {0.9, 0.2}, {1.3, 0}});
  return [=](Pose& p, const Struck& b, double t) {
    const double k = over(t), d = pull(t);
    oneHand(p, b);
    p.reachOver(L, {.at = {0.14 - 0.04 * d, 0.2 - 0.05 * d, 0.5 - 0.1 * d}, .space = "body", .elbow = V3{0.8, -0.7, 0}, .roll = -40.0, .mix = k});
    p.fingers(L, 0.2 + 0.5 * d);
  };
}

/** Low in both hands, and what the right one does the left one does after it. */
const List<Station>& TWIN() {
  static const List<Station> list{
    {0.12, {-0.42, 0, 0.06}, {-0.5, 0.7, 0.3}, {-0.1, -0.4, 0.9}, V3{-0.9, -0.6, -0.5}},
    {0.23, {-0.4, 0.2, -0.02}, {-0.32, 0.84, -0.44}, {-0.2, 0.36, 0.9}, V3{-0.9, -0.5, -0.5}},
    {0.31, {-0.32, 0.17, 0.36}, {-0.5, 0.82, 0.26}, {0.4, -0.05, 0.9}, V3{-0.8, -0.7, -0.1}},
    {0.37, {-0.02, 0.02, 0.58}, {-0.18, 0.45, 0.87}, {0.8, -0.5, 0.35}, V3{-0.4, -1, 0}},
    {0.45, {0.16, -0.12, 0.48}, {0.42, 0.12, 0.9}, {0.78, -0.52, -0.32}},
    {0.56, {0.16, -0.2, 0.34}, {0.72, 0.1, 0.68}, {0.6, -0.5, -0.6}, V3{-0.3, -1, 0}},
    {0.84, {-0.12, -0.3, 0.26}, {0.2, -0.1, 0.97}, {0.1, -0.98, -0.1}, V3{-0.45, -0.6, -0.8}},
    {1.15, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow},
  };
  return list;
}
List<Station> twin(const List<Station>& list, Hand side, double late) {
  const Station low{0, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow};
  List<Station> all{low};
  if (late) all.push_back(low), all.back().t = late * 0.5;
  for (const Station& s : list) all.push_back(s), all.back().t = &s == &list.back() ? 1.3 : s.t + late;
  return side == R ? all : other(all);
}
Moved BOTH_BLADES() {
  Moved m = from(LOW_BLADE);
  m.blow = {
    .hips = {{0, 0, -0.036, 0, 1, 0}, {0.18, -0.02, -0.07, -0.03, 3, -24}, {0.37, 0.01, -0.12, 0.13, 7, 18}, {0.48, 0.02, -0.125, 0.15, 7, 26}, {0.64, -0.005, -0.13, 0.19, 8, -12}, {0.76, -0.02, -0.125, 0.2, 7, -24}, {1.0, -0.01, -0.07, 0.08, 4, -8}, {1.3, 0, -0.036, 0, 1, 0}},
    .trunk = {{0, 2, 0, 1}, {0.2, 0, -32, 4}, {0.38, 9, 16, -3}, {0.5, 10, 30, -4}, {0.65, 11, -12, 3}, {0.78, 11, -30, 4}, {1.02, 5, -8, 1}, {1.3, 2, 0, 1}},
    .arm = twin(TWIN(), R, 0),
    .free = {{0, -68, -5, 26, -8, 0}},
    .steps = {{L, 0.17, 0.36, 0.08, 0.36, 8}, {R, 0.45, 0.63, -0.1, 0.2, 20}, {L, 0.84, 1.02, 0.06, 0.02, 18}, {R, 1.02, 1.2, -0.06, -0.02, 14}},
    .heels = {{0, 0, 0}, {0.38, 0, 28}, {0.5, 0, 26}, {0.64, 16, 0}, {0.8, 14, 0}, {0.96, 0, 0}},
  };
  return m;
}
Held twoBlades() {
  return [left = blow(twin(TWIN(), L, 0.27))](Pose& p, const Struck& b, double t) { oneHand(p, b), strikes(p, L, left(t)), p.fingers(L, 1); };
}

// (caught with the strong of the blade close to the cross, the point up, and beaten out to the other side; then over and in, before they are back)
const Moved& TURNED() {
  static const Moved m = next(from(LOW_BLADE), {
    .hips = {{0.08, 0.062, -0.055, -0.012, 2, 2}, {0.17, 0.0, -0.085, -0.05, 3, 8}, {0.3, 0.01, -0.09, -0.06, 2, 14}, {0.5, 0.005, -0.085, -0.04, 3, 10}},
    .trunk = {{0.16, 3, 8, 2}, {0.3, 0, 18, 1}, {0.5, 1, 14, 1}},
    .arm = {
      {0.09, {-0.3, -0.16, 0.34}, {-0.18, 0.62, 0.76}, {0.3, -0.7, 0.62}, V3{-0.6, -1, -0.3}},
      {0.18, {-0.14, -0.06, 0.44}, {0.06, 0.93, 0.36}, {0.6, -0.32, 0.73}, V3{-0.6, -1, -0.1}},
      {0.28, {0.05, -0.05, 0.4}, {0.28, 0.93, 0.24}, {0.8, -0.35, 0.48}, V3{-0.4, -1, 0}},
      {0.5, {0.02, -0.02, 0.38}, {0.2, 0.97, 0.1}, {0.7, -0.2, 0.68}},
    },
    .free = {{0.18, -62, 12, 74, -46, 3}, {0.5, -60, 14, 78, -48, 3}},
    .steps = {{R, 0.045, 0.175, -0.08, -0.16, 30}},
    .heels = {{0.18, 6, 0}, {0.5, 4, 0}},
  });
  return m;
}
Moved ANSWERED() {
  return next(TURNED(), {
    .hips = {{0.1, -0.01, -0.09, -0.02, 3, -6}, {0.27, 0.01, -0.13, 0.2, 9, 16}, {0.38, 0.015, -0.15, 0.25, 10, 22}, {0.54, 0.01, -0.14, 0.23, 9, 18}, {0.8, 0, -0.07, 0.07, 3, 4}, {1.0, 0, -0.036, 0, 1, 0}},
    .trunk = {{0.12, 1, -10, 3}, {0.28, 11, 12, -2}, {0.4, 14, 24, -3}, {0.56, 12, 20, -3}, {1.0, 2, 0, 1}},
    .arm = {
      {0.09, {-0.1, 0.14, 0.32}, {-0.1, 0.9, -0.42}, {0.15, 0.4, 0.9}, V3{-0.7, -0.8, 0}},
      {0.18, {-0.14, 0.24, 0.4}, {-0.16, 0.92, 0.36}, {0.2, -0.32, 0.93}, V3{-0.8, -0.7, 0}},
      {0.26, {-0.03, 0.06, 0.66}, {0.06, 0.5, 0.86}, {0.2, -0.85, 0.48}, V3{-0.6, -0.9, -0.1}},
      {0.36, {0.12, -0.12, 0.6}, {0.46, 0.16, 0.87}, {0.3, -0.95, 0}},
      {0.54, {0.16, -0.2, 0.46}, {0.62, 0.0, 0.78}, {0.1, -0.98, -0.1}},
      {0.78, {-0.04, -0.34, 0.32}, {0.24, -0.2, 0.95}, {0, -0.96, -0.26}},
      {1.0, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow},
    },
    .free = {{0.1, -58, 14, 74, -40, 4}, {0.3, -50, -26, 46, 0, 2}, {0.5, -48, -36, 44, 0, 2}, {1.0, -68, -5, 26, -8, 0}},
    .steps = {{L, 0.08, 0.27, 0.07, 0.48, 6}, {L, 0.56, 0.78, 0.06, 0.02, 18}, {R, 0.78, 0.94, -0.06, -0.02, 14}},
    .heels = {{0.1, 0, 4}, {0.29, 0, 30}, {0.54, 0, 26}, {0.74, 0, 0}},
  });
}

/** What else is said of a blow: it ends in a pose to go on from; it is for a haft as long on a small body as on a big one. */
struct More { bool holds = false, sized = false; };
ClipDef strike(const char* label, double duration, const Moved& m, Held held, const More& more = {}) {
  return {.label = label, .group = "Fight", .duration = duration, .loop = false, .holds = more.holds, .sized = more.sized, .fn = fights(m, std::move(held))};
}

}  // namespace

const Named<ClipDef>& STRIKES() {
  static const Named<ClipDef> defs{
    {"CutAcross", strike("Cut across", 0.76, ACROSS(), oneHanded, {.holds = true})},
    {"CutBack", strike("Cut back across", 0.72, BACK(), oneHanded, {.holds = true})},
    {"CutDown", strike("Cut down", 1.1, DOWN(), oneHanded)},
    {"HewAcross", strike("Hew across, in both hands", 0.98, ROUND(), twoHands, {.holds = true, .sized = true})},
    {"HewBack", strike("Hew back across, in both hands", 0.94, ROUND_BACK(), twoHands, {.holds = true, .sized = true})},
    {"HewDown", strike("Hew down, in both hands", 1.45, ROUND_DOWN(), twoHands, {.sized = true})},
    {"BladeParry", strike("Parry with a blade", 0.5, TURNED(), oneHanded, {.holds = true})},
    {"Riposte", strike("Riposte", 1, ANSWERED(), oneHanded)},
    {"ReverseStab", strike("Stab down with a dagger", 0.95, REVERSED(), reversed)},
    {"BackStab", strike("Stab somebody from behind", 1.3, FROM_BEHIND(), behind())},
    {"TwinCut", strike("Cut with a blade in each hand", 1.3, BOTH_BLADES(), twoBlades())},
    {"StaffSweep", strike("Sweep a staff round", 0.84, SWEEP(), staff([](double t) { return smoothstep(0.02, 0.2, t); }), {.holds = true})},
    {"StaffButt", strike("Strike with the butt of a staff", 0.74, BUTT(), staff([](double) { return 1.0; }), {.holds = true})},
    {"StaffDown", strike("Bring a staff down", 1.3, STAFF_DOWN(), staff([](double t) { return 1 - smoothstep(0.86, 1.06, t); }))},
  };
  return defs;
}

}  // namespace fx::anim
