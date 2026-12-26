#include "facing.h"

#include "../core/math.h"
#include "going.h"
#include "manner.h"

namespace fx::anim {
namespace {

/** How far out of the middle a hip joint is, in leg lengths. */
constexpr double HIP = 0.097;

/** The pose of one: the way it goes (degrees to the left of the way it faces), how far the hips are turned (to the left), and the numbers of its legs. */
PoseFn facing(double heading, double turned, const Going& g) {
  const bool backwards = abs(heading) > 100;
  const auto moves = legs(g);
  const double S = g.down;
  const bool runs = S < 0.5;
  // how far a foot is lifted over the path of its legs, and in how much of its way: a run backwards folds its knee late, and the toes would come down again behind the push
  const double skim = runs && backwards ? 0.03 : 0.017, edge = runs && backwards ? 0.1 : 0.16;
  // the way the legs' own ahead points, and how far that is off the hips
  const double way = backwards ? heading - 180 * sign(heading) : heading, off = way - turned, wx = sin(way * DEG), wz = cos(way * DEG);
  const double tx = cos(turned * DEG), tz = -sin(turned * DEG), tip = g.lean[0] + g.lean[1];
  return [=](Pose& p, double, double u) {
    const Manner& m = p.manner;
    const Moves step = moves(paceOf(m));
    const double at = backwards ? S - u : u;
    const HipsAt h = step.hips(at);
    const double a = at * TAU;
    const double rolls = 1 + 0.8 * m.heavy - 0.2 * m.old, turns = 1 - 0.4 * m.old - 0.2 * m.heavy, wide = (runs ? 0.014 : 0.03) + 0.035 * m.heavy + 0.012 * m.old;
    p.hips(h.x * rolls * wz, h.y, -h.x * rolls * wx, h.pitch - 3 * m.heavy, turned + h.yaw, h.roll * rolls);
    // the chest on whoever is faced, less what the back does not give, and a little of the arms' swing in it
    const double chest = 0.2 * turned + g.turn[1] * turns * cos(a - 0.12);
    p.spine(g.lean[1] - 3 * m.heavy + (runs ? 2 : 1) * cos(2 * a - 2 * TAU * S * 0.5), chest - turned - h.yaw, -1.25 * h.roll * rolls);
    // (the lean is along the hips: seen from the head it is ahead and to the side)
    p.head(-tip * 0.7 * cos(turned * DEG) + 4 * m.heavy + (runs ? 2 : 1.2) * cos(2 * a - 0.9), -chest * 0.96, 0.7 * tip * sin(turned * DEG) + 0.3 * h.roll * rolls);
    // the arms up and ready before the chest, swung a little against the legs
    for (const double side : {1, -1}) {
      const auto go = [&](double by) { return 0.5 - 0.5 * side * cos(a - by); };
      p.arm(side > 0 ? L : R, {
        .raise = -90 + g.off + 8 * m.heavy, .swing = lerp(g.arm[1], g.arm[0], go(0.1)) + tip * 0.6, .fwd = lerp(0, g.inward, go(0.42)), .twist = 6,
        .elbow = lerp(g.elbow[1], g.elbow[0], go(0.42)), .shrug = 2 + 3 * (go(0) - 0.5), .wrist = {lerp(-4, 8, go(0.85)), 0, 0},
      });
    }
    p.fingers(both, g.curl);
    // each foot under its own hip joint as the hips are turned, and along the way that is gone; the toes between the two
    const double toes = turned + (S < 0.3 ? 0.55 : 0.4) * off, out = (runs ? 3 : 6) + 6 * m.heavy;
    for (const Hand side : {L, R}) {
      const double s = side == L ? 1 : -1, by = side == L ? 0 : 0.5;
      const double v = u + by - floor(u + by), k = clamp((v - S) / (1 - S), 0, 1);
      // (the sole well clear of the floor on its way: these are mixed with each other, and a mixture passes lower than either)
      const double lift = skim * smoothstep(0, edge, min(k, 1 - k));
      const auto [y, z, pitch] = step.foot(backwards ? S - u - by : u + by);
      const double far = s * (HIP + wide);
      p.foot(side, {.x = far * tx - s * HIP + wx * z, .y = y + lift, .z = far * tz + wz * z, .pitch = pitch, .yaw = s * toes + out});
    }
  };
}

enum Pace : uint8_t { Slow, Jog, Run };
constexpr Pace PACES[] = {Slow, Jog, Run};
/** The legs at each pace, along the way and backwards: shorter and quicker strides than somebody takes who looks where they go. (`down` is on a key of the baked clip: between two, a foot would begin to leave the ground before its time.) */
Going legsOf(Pace pace, double heading) {
  const bool back = abs(heading) > 100;
  if (pace == Slow) {
    Going g = goingAt(Way::walk, 1.3);
    g.time = 28 / 30.0, g.down = 17 / 28.0, g.ride = -0.05, g.lean = {5, 4}, g.turn = {5, 5};
    if (back) g.ahead = 0.42, g.sink = 0.016, g.list = 3, g.sway = 0.035, g.heel = {-9, 0.7, 30, 0}, g.thigh = {0, 0, 0, 0, 14, 30, 26}, g.knee = {0, 0, 0, 0, 58, 38, 10};
    else g.sink = 0.018, g.list = 3.5, g.sway = 0.03, g.heel = {-12, 0.58, 54, 4}, g.thigh = {0, 0, 0, 0, 14, 32, 28}, g.knee = {0, 0, 0, 0, 60, 38, 8};
    return g;
  }
  Going g = goingAt(Way::run, pace == Jog ? 3 : 6);
  if (pace == Jog) {
    g.turn = {6, 6};
    if (back) g.time = 18 / 30.0, g.down = 13 / 36.0, g.ahead = 0.42, g.ride = -0.085, g.sink = 0.028, g.lean = {7, 6}, g.list = 3, g.heel = {-6, 0.5, 34, 6}, g.thigh = {0, 0, -14, -8, 16, 38, 34}, g.knee = {0, 0, 44, 58, 74, 52, 20};
    else g.time = 20 / 30.0, g.down = 14 / 40.0, g.ride = -0.07, g.sink = 0.03, g.lean = {8, 6}, g.list = 3.5;
  } else if (back) g.time = 16 / 30.0, g.down = 9 / 32.0, g.ahead = 0.42, g.ride = -0.1, g.sink = 0.028, g.lean = {9, 7}, g.turn = {7, 7}, g.list = 3, g.heel = {-4, 0.45, 44, 12}, g.thigh = {0, 0, -24, -18, 18, 48, 40}, g.knee = {0, 0, 40, 64, 92, 68, 24};
  else g.time = 18 / 30.0, g.down = 9 / 36.0, g.ride = -0.08, g.sink = 0.03, g.lean = {11, 8}, g.turn = {8, 7}, g.list = 4;
  return g;
}
/** Arms that are ready for something: closer in and less of a swing than a runner's. */
void ready(Going& g, Pace pace) {
  g.off = 20;
  if (pace == Slow) g.arm = {24, 2}, g.elbow = {78, 62}, g.inward = 16, g.curl = 0.45;
  else if (pace == Jog) g.arm = {34, -6}, g.elbow = {92, 74}, g.inward = 14, g.curl = 0.55;
  else g.arm = {44, -18}, g.elbow = {98, 78}, g.inward = 12, g.curl = 0.6;
}
/** The eight ways but the one ahead and the one back: how far to the left, and how far the hips turn with it at each pace. */
struct WayAt { const char* label; double heading; V3 hips; const char *left[3], *right[3]; };
constexpr WayAt WAYS[] = {
  {"ahead and to the", 45, {24, 30, 34}, {"PaceAheadLeft", "JogAheadLeft", "RunAheadLeft"}, {"PaceAheadRight", "JogAheadRight", "RunAheadRight"}},
  {"to the", 90, {42, 48, 47}, {"PaceLeft", "JogLeft", "RunLeft"}, {"PaceRight", "JogRight", "RunRight"}},
  {"back and to the", 135, {-22, -26, -30}, {"PaceBackLeft", "JogBackLeft", "RunBackLeft"}, {"PaceBackRight", "JogBackRight", "RunBackRight"}},
};
constexpr const char *BACK[] = {"PaceBack", "JogBack", "RunBack"}, *LABEL[] = {"Walk", "Jog", "Run"};

/** All of them: a pace, each way to the left and to the right, and straight back. */
struct One { Str name; Pace pace; Str label; double heading, hips; };
const List<One>& ALL() {
  static const List<One> all = [] {
    List<One> all;
    for (const Pace pace : PACES) {
      for (const WayAt& w : WAYS) for (const double s : {1, -1}) all.push_back({(s > 0 ? w.left : w.right)[pace], pace, Str(w.label) + (s > 0 ? " left" : " right"), s * w.heading, s * w.hips[pace]});
      all.push_back({BACK[pace], pace, "back", 180, 0});
    }
    return all;
  }();
  return all;
}

}  // namespace

const Named<ClipDef>& FACING() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> all;
    for (const One& o : ALL()) {
      Going g = legsOf(o.pace, o.heading);
      ready(g, o.pace);
      g = fitted(g);
      ClipDef def{.label = Str(LABEL[o.pace]) + " " + o.label + ", facing ahead", .group = "Move", .duration = g.time, .loop = true, .speed = g.speed, .heading = o.heading, .paced = true};
      if (o.pace != Slow) def.fine = true;
      def.fn = facing(o.heading, o.hips, g);
      all.emplace_back(o.name, std::move(def));
    }
    return all;
  }();
  return all;
}
const Named<Faced>& FACED() {
  static const Named<Faced> all = [] {
    Named<Faced> all;
    for (const One& o : ALL()) all.emplace_back(o.name, Faced{legsOf(o.pace, o.heading).down, o.hips});
    return all;
  }();
  return all;
}
const List<List<Str>>& FACING_WAYS() {
  static const List<List<Str>> all = [] {
    List<List<Str>> all;
    for (const WayAt& w : WAYS) for (const auto& names : {w.left, w.right}) all.push_back({names[Slow], names[Jog], names[Run]});
    all.push_back({BACK[Slow], BACK[Jog], BACK[Run]});
    return all;
  }();
  return all;
}

}  // namespace fx::anim
