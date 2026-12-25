#include "going.h"
#include "../core/math.h"
#include "manner.h"
#include "weight.h"

namespace fx::anim {
namespace {

/** The reference leg in its own lengths: the thigh, the shin, the ankle over the sole, the ball of the foot ahead of the ankle and how high its joint is, the heel behind, the hip joints under and beside the middle of the hips. */
constexpr double THIGH = 0.512, SHIN = 0.488, ANKLE = 0.0907, BALL = 0.1497, BALL_UP = 0.0227, HEEL = 0.0816, HIP_DOWN = 0.0454, HIP_OUT = 0.097;

/** The length a leg in the air begins to be held back at, on its way to straight. */
constexpr double LONG = 0.962;

/** A row of the table: what a way of going is made of at the speed it begins with. */
const List<Going>& rowsOf(Way way) {
  static const List<Going> walk{
    {.speed = 0.4, .time = 56 / 30.0, .down = 0.69, .ahead = 0.42, .thigh = {15, 0, -9, -8, 10, 22, 17}, .knee = {6, 34, 40, 14, 50, 26, 4}, .heel = {-8, 0.66, 42, 0}, .ride = -0.014, .sink = 0.007, .lean = {2, 2}, .turn = {4, 7}, .list = 3, .sway = 0.052, .arm = {7, -9}, .elbow = {22, 14}, .inward = -2, .off = 11, .curl = 0.28},
    {.speed = 0.8, .time = 42 / 30.0, .down = 0.655, .ahead = 0.41, .thigh = {20, 1, -13, -12, 12, 27, 23}, .knee = {5, 37, 42, 14, 57, 30, 3}, .heel = {-14, 0.62, 52, 2}, .ride = -0.017, .sink = 0.012, .lean = {2, 2}, .turn = {6, 11}, .list = 4, .sway = 0.044, .arm = {14, -16}, .elbow = {27, 14}, .inward = -2, .off = 12, .curl = 0.28},
    {.speed = 1.3, .time = 32 / 30.0, .down = 0.62, .ahead = 0.4, .thigh = {25, 0, -18, -17, 13, 31, 28}, .knee = {5, 39, 44, 15, 62, 32, 3}, .heel = {-20, 0.58, 60, 4}, .ride = -0.021, .sink = 0.021, .lean = {3, 2}, .turn = {8, 15}, .list = 5, .sway = 0.034, .arm = {23, -25}, .elbow = {34, 13}, .inward = -1, .off = 13, .curl = 0.3},
    {.speed = 1.95, .time = 28 / 30.0, .down = 0.585, .ahead = 0.39, .thigh = {29, -2, -22, -21, 13, 36, 32}, .knee = {6, 40, 46, 16, 66, 35, 4}, .heel = {-23, 0.54, 64, 6}, .ride = -0.035, .sink = 0.028, .lean = {5, 3}, .turn = {10, 20}, .list = 5.5, .sway = 0.026, .arm = {27, -36}, .elbow = {46, 22}, .inward = 4, .off = 15, .curl = 0.36},
  };
  static const List<Going> run{
    {.speed = 2.4, .time = 22 / 30.0, .down = 0.37, .ahead = 0.36, .thigh = {25, -19, -21, -12, 14, 38, 35}, .knee = {18, 22, 42, 68, 92, 54, 16}, .heel = {-9, 0.4, 56, 22}, .ride = -0.045, .sink = 0.028, .lean = {7, 5}, .turn = {7, 15}, .list = 4, .sway = 0.016, .arm = {12, -42}, .elbow = {92, 78}, .inward = 12, .off = 19, .curl = 0.5},
    {.speed = 3.7, .time = 22 / 30.0, .down = 0.3, .ahead = 0.35, .thigh = {30, -26, -29, -18, 18, 54, 46}, .knee = {18, 14, 38, 80, 120, 80, 18}, .heel = {-7, 0.36, 62, 26}, .ride = -0.052, .sink = 0.03, .lean = {10, 7}, .turn = {9, 20}, .list = 5, .sway = 0.012, .arm = {22, -58}, .elbow = {98, 80}, .inward = 11, .off = 20, .curl = 0.55},
    {.speed = 5.1, .time = 20 / 30.0, .down = 0.25, .ahead = 0.35, .thigh = {32, -30, -33, -21, 22, 66, 52}, .knee = {19, 11, 36, 86, 130, 92, 20}, .heel = {-3, 0.32, 64, 28}, .ride = -0.058, .sink = 0.03, .lean = {12, 9}, .turn = {11, 24}, .list = 5, .sway = 0.01, .arm = {28, -66}, .elbow = {100, 82}, .inward = 9, .off = 21, .curl = 0.55},
    {.speed = 6.8, .time = 18 / 30.0, .down = 0.215, .ahead = 0.36, .thigh = {33, -32, -35, -20, 26, 76, 55}, .knee = {20, 10, 40, 98, 138, 98, 22}, .heel = {2, 0.28, 64, 28}, .ride = -0.062, .sink = 0.028, .lean = {14, 11}, .turn = {12, 26}, .list = 4.5, .sway = 0.008, .arm = {31, -72}, .elbow = {98, 82}, .inward = 7, .off = 21, .curl = 0.35},
  };
  static const List<Going> leap{
    {.speed = 5.1, .time = 20 / 30.0, .down = 0.25, .ahead = 0.35, .thigh = {32, -30, -33, -21, 22, 66, 52}, .knee = {19, 11, 36, 86, 130, 92, 20}, .heel = {-3, 0.32, 64, 28}, .ride = -0.058, .sink = 0.03, .lean = {12, 9}, .turn = {11, 24}, .list = 5, .sway = 0.01, .arm = {28, -66}, .elbow = {100, 82}, .inward = 9, .off = 21, .curl = 0.55},
    {.speed = 6.6, .time = 24 / 30.0, .down = 0.185, .ahead = 0.36, .thigh = {33, -33, -37, -31, 24, 76, 56}, .knee = {18, 9, 28, 60, 126, 90, 22}, .heel = {-2, 0.3, 66, 34}, .ride = -0.066, .sink = 0.03, .lean = {12, 9}, .turn = {13, 28}, .list = 5, .sway = 0.01, .arm = {34, -70}, .elbow = {88, 70}, .inward = 6, .off = 24, .curl = 0.45},
    {.speed = 8.6, .time = 28 / 30.0, .down = 0.125, .ahead = 0.38, .thigh = {34, -33, -37, -34, 26, 84, 60}, .knee = {18, 8, 22, 48, 122, 86, 22}, .heel = {-2, 0.3, 68, 40}, .ride = -0.072, .sink = 0.03, .lean = {10, 8}, .turn = {15, 32}, .list = 5, .sway = 0.01, .arm = {42, -74}, .elbow = {74, 56}, .inward = 4, .off = 30, .curl = 0.35},
  };
  return way == Way::walk ? walk : way == Way::run ? run : leap;
}

double mixRow(double a, double b, double k) { return lerp(a, b, k); }
template <size_t N> std::array<double, N> mixRow(const std::array<double, N>& a, const std::array<double, N>& b, double k) {
  std::array<double, N> out;
  for (size_t i = 0; i < N; i++) out[i] = lerp(a[i], b[i], k);
  return out;
}

double ease(double k) { return k * k * (3 - 2 * k); }
/** What is left of a gap at one end of the swing: `gap` in place and `rate` in speed at 0, nothing of either from 1 on. */
double heal(double k, double gap, double rate) { return k >= 1 ? 0 : pow(1 - k, 3) * (gap * (1 + 3 * k + 6 * k * k) + rate * k * (1 + 3 * k)); }

/** The foot's spot on the floor and its pitch, from the ankle and back again: it turns about the ball with the heel up, about the heel with the toes up. */
V2 about(double pitch) {
  const double p = pitch * DEG, y = pitch >= 0 ? BALL_UP : 0, z = pitch >= 0 ? BALL : -HEEL, ay = ANKLE - y, az = -z;
  return {y + ay * cos(p) - az * sin(p) - ANKLE, z + ay * sin(p) + az * cos(p)};
}

}  // namespace

V2 span(Way way) { return {rowsOf(way).front().speed, rowsOf(way).back().speed}; }

Going goingAt(Way way, double speed) {
  const List<Going>& rows = rowsOf(way);
  size_t i = 0;
  while (i + 2 < rows.size() && speed > rows[i + 1].speed) i++;
  const Going &a = rows[i], &b = rows[i + 1];
  const double k = clamp((speed - a.speed) / (b.speed - a.speed), 0, 1);
  Going g;
  g.speed = speed;
  const auto mix = [&](auto... field) { ((g.*field = mixRow(a.*field, b.*field, k)), ...); };
  mix(&Going::time, &Going::down, &Going::ahead, &Going::thigh, &Going::knee, &Going::heel, &Going::ride, &Going::sink, &Going::lean, &Going::turn, &Going::list, &Going::sway, &Going::arm, &Going::elbow, &Going::inward, &Going::off, &Going::curl);
  return g;
}

/** The legs of a way of going at one pace: what `legs` makes, worked out once. */
struct Stepping {
  Going g;
  double z;
  double S, T;
  bool runs;
  /** Of a run: the seconds both feet are off the ground, and how things fall, in leg lengths. */
  double air, G;
  Curve heel, thigh, knee, point;
  double old, less, far, front;
  double top, low, up, fell;
  double drive, over, F;
  /** What of the weight the thrown legs take up, round the stride; nothing for a walk. */
  List<double> soft;
  /** Where the swing misses the ground's own path at its two ends: in place, in speed. */
  std::array<V2, 3> leave{}, land{};

  Stepping(const Going& g, double z, double k) : g(g), z(z) {
    S = g.down, runs = S < 0.5, T = g.time;
    // How far the foot goes back while it is down.
    const double back = (g.speed * S * T) / LEG;
    air = runs ? (0.5 - S) * T : 0, G = GRAVITY / LEG;
    heel = curve({{0, g.heel[0]}, {S * (runs ? 0.16 : 0.12), 0}, {S * g.heel[1], 0}, {S * lerp(g.heel[1], 1, 0.5), g.heel[2] * 0.36}, {S, g.heel[2]}, {S + 0.03, g.heel[2] * 1.06}});

    old = clamp((1 - k) / 0.24, 0, 1), less = 1 - 0.3 * old, far = back * k, front = far * g.ahead;
    // the hips' height: over the foot in a walk, highest as the legs pass; in a run a spring to the moment the foot leaves and a flight between
    top = g.ride, low = g.ride - g.sink;
    up = air > 0 ? (low - top) / air + (G * air) / 2 : 0, fell = up - G * air;
    // the leg in the air: how the joints are swung, and where that puts the foot
    F = 1 - S;
    const double E = 0.5 - S, mid = runs ? 0.5 + 0.5 * S : S + 0.42 * F, high = runs ? 0.5 + S : S + 0.74 * F;
    const auto [t0, t1, t2, t3, t4, t5, t6] = g.thigh;
    const auto [k0, k1, k2, k3, k4, k5, k6] = g.knee;
    // (a runner's shin hangs from the driven knee until late; in a leap the leg is thrown open at once)
    const double unfold = 0.38 + 0.3 * clamp((E * T - 0.17) / 0.1, 0, 1);
    thigh = runs
      ? curve({{S - 0.06, t1 + 9}, {S, t1}, {S + 0.45 * E, t2}, {0.5, t3}, {mid, t4}, {high, t5 - 1}, {high + 0.4 * (1 - high), lerp(t5, t6, 0.35)}, {high + 0.8 * (1 - high), t6 - 4}, {1, t0}, {1.05, t0 - 4}})
      : curve({{S - 0.06, t1 - 7}, {S, t1}, {mid, lerp(t4, t5, 0.3)}, {high, t5}, {S + 0.9 * F, t6}, {1, t0}, {1.05, t0 - 3}});
    knee = runs
      ? curve({{S - 0.06, k1 + 3}, {S, k1}, {S + 0.45 * E, k2}, {0.5, k3}, {0.5 + 0.38 * S, k4}, {high, k5}, {high + 0.45 * (1 - high), lerp(k5, k6, unfold)}, {high + 0.88 * (1 - high), k6 - 3}, {1, k0}, {1.05, k0 + 5}})
      : curve({{S - 0.06, k1 - 14}, {S, k1}, {S + 0.25 * F, k4 - 3}, {S + 0.38 * F, k4}, {high, k5}, {S + 0.93 * F, k6}, {1, k0}, {1.05, k0 + 5}});
    point = runs ? curve({{S, g.heel[3]}, {0.5, g.heel[3] * 0.8}, {high, 4}, {high + 0.7 * (1 - high), -4}, {1, -2}}) : curve({{S, 14 + g.heel[3]}, {mid, 0}, {high, -3}, {1, -2}});
    drive = 1 - 0.25 * old;
    over = F * (runs ? 0.5 : 0.45);
    join();
    if (runs) {
      constexpr int N = 64;
      std::array<double, N> at;
      for (int i = 0; i < N; i++) at[i] = leg(double(i) / N) + leg(double(i) / N + 0.5);
      double sum = 0;
      for (const double a : at) sum += a;
      const double mean = sum / N;
      List<double> table;
      for (int i = 0; i < N; i++) table.push_back((at[(i + N - 1) % N] + 2 * at[i] + at[(i + 1) % N]) / 4 - mean);
      soft = std::move(table);
      join();
    }
  }

  double ground(double u) const { return front - (far * u) / S; }
  /** What the weight does: the hips are where that leaves them once the legs are thrown about, `borne`. */
  double weight(double u) const {
    double s = u * 2;
    s -= floor(s);
    const double d = 2 * S;
    if (!runs) return g.ride - g.sink * (0.5 + 0.5 * cos(TAU * (s - 0.09)));
    if (s >= d) {
      const double t = ((s - d) * T) / 2;
      return top + up * t - (G * t * t) / 2;
    }
    const double q = s / d;
    return low + (top - low) * ease(q) - ((S * T) / PI) * sin(PI * q) * lerp(-fell, up, q);
  }
  double borne(double u) const {
    if (soft.empty()) return 0;
    const int N = static_cast<int>(soft.size());
    const double x = (u - floor(u)) * N, i = floor(x);
    const int n = static_cast<int>(i);
    return lerp(soft[n % N], soft[(n + 1) % N], x - i);
  }
  HipsAt hips(double u) const {
    const double a = u * TAU, over = 0.55 * S * TAU;
    return {.y = weight(u) - borne(u), .pitch = g.lean[0], .yaw = -g.turn[0] * less * cos(a), .roll = g.list * cos(a - over), .x = g.sway * cos(a - over)};
  }
  /** The left hip joint, from the middle of the hips at rest on the floor under it: how high, how far ahead. */
  V2 joint(const HipsAt& h) const {
    const double p = h.pitch * DEG, w = h.yaw * DEG, r = h.roll * DEG;
    // (its place in the pelvis, rolled, tipped and turned: to the left, down)
    const double x = HIP_OUT * cos(r) + HIP_DOWN * sin(r), y = HIP_OUT * sin(r) - HIP_DOWN * cos(r);
    return {h.y + y * cos(p) + HIP_DOWN, z + y * sin(p) * cos(w) - x * sin(w)};
  }
  V3 swung(double u) const {
    const double a = thigh(u) * drive * DEG, b = knee(u) * (1 - 0.15 * old) * DEG;
    const auto [hy, hz] = joint(hips(u));
    const double pitch = (b - a) / DEG + point(u);
    const auto [ay, az] = about(pitch);
    return {1 - THIGH * cos(a) - SHIN * cos(b - a) + hy - ay, THIGH * sin(a) - SHIN * sin(b - a) + hz - az, pitch};
  }
  V3 on(double u) const { return {0, ground(u), heel(u)}; }
  /** Where the swing misses the ground's own path, at one end of it. */
  template <class Want> std::array<V2, 3> gap(double at, Want want, double way) const {
    const double e = 0.004;
    const V3 was = swung(at), to = want(at), was1 = swung(at + way * e), to1 = want(at + way * e);
    std::array<V2, 3> out;
    for (int i = 0; i < 3; i++) out[i] = {to[i] - was[i], (to1[i] - was1[i] - (to[i] - was[i])) / e};
    return out;
  }
  /** (it lifts off as the ground carried it, and is on its way back at the ground's speed as it comes down) */
  void join() {
    const auto off = gap(S, [&](double u) -> V3 { return u <= S ? on(u) : V3{0, ground(u), g.heel[2]}; }, 1);
    const auto down = gap(1, [&](double u) -> V3 { return u >= 1 ? on(u - 1) : V3{0, ground(u - 1), g.heel[0]}; }, -1);
    leave = off, land = down;
  }
  V3 foot(double u) const {
    u -= floor(u);
    if (u < S) return on(u);
    V3 at = swung(u);
    for (int i = 0; i < 3; i++) at[i] += heal((u - S) / over, leave[i][0], leave[i][1] * over) + heal((1 - u) / over, land[i][0], land[i][1] * over);
    // no leg goes out straight: one at its full length snaps as it comes off it
    const auto [oy, oz] = about(at[2]);
    const auto [jy, jz] = joint(hips(u));
    const double dy = at[0] + oy - 1 - jy, dz = at[1] + oz - jz, far = hyp(dy, dz);
    if (far > LONG) {
      const double to = LONG + (0.988 - LONG) * (1 - exp((LONG - far) / (0.988 - LONG))), k = (to / far - 1) * min(1, (u - S) / 0.03, (1 - u) / 0.03);
      at[0] += dy * k;
      at[1] += dz * k;
    }
    // the toes and the heel stay off the floor on the way
    const double p = at[2] * DEG, k = (u - S) / F, clear = runs ? 0.048 * ease(clamp(min(k / 0.3, (1 - k) / 0.2), 0, 1)) : 0.02 * sin(PI * k);
    const double ay = about(at[2])[0], ankle = at[0] + ay + ANKLE;
    const double sole = ankle - ANKLE * cos(p), lowest = min(sole - BALL * sin(p), sole + HEEL * sin(p));
    const double need = clear - lowest;
    if (need > -0.02) at[0] += need >= 0.02 ? need : pow(need + 0.02, 2) / 0.08;
    return at;
  }
  /** How high the weight of the two legs is against the hips, at each moment: what goes up in them takes the hips down. */
  double leg(double u) const {
    const auto [y, z, pitch] = foot(u);
    const auto [ay, az] = about(pitch);
    const auto [hy, hz] = joint(hips(u));
    const double dy = y + ay - 1 - hy, dz = z + az - hz;
    const double far = min(hyp(dy, dz), 0.9995), kink = acos(clamp((THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far), -1, 1)) + atan2(dz, -dy);
    const double ky = -THIGH * cos(kink);
    return 0.1 * 0.43 * ky + 0.0465 * lerp(ky, dy, 0.43) + 0.0145 * dy;
  }
};

HipsAt Moves::hips(double u) const { return of->hips(u); }
V3 Moves::foot(double u) const { return of->foot(u); }

Fn<Moves(double)> legs(const Going& g, double z) {
  return paced([=](double k) { return Moves{std::make_shared<const Stepping>(g, z, k)}; });
}

namespace {

/** Those legs under a body that goes easily: the turns of the trunk, the swing of the arms, a head that stays on the road. */
PoseFn worn(const Going& g, const Fn<Moves(double)>& moves) {
  const double S = g.down;
  const bool runs = S < 0.5;
  return [=](Pose& p, double, double u) {
    const Manner& m = p.manner;
    const double k = paceOf(m);
    const Moves step = moves(k);
    const HipsAt h = step.hips(u);
    const double a = u * TAU;
    const double rolls = 1 + 0.8 * m.heavy - 0.2 * m.old, turns = 1 - 0.4 * m.old - 0.2 * m.heavy + 0.1 * m.young, wide = (runs ? 0.012 : 0.03) + 0.035 * m.heavy + 0.012 * m.old;
    p.hips(h.x * rolls, h.y, 0, h.pitch - 3 * m.heavy, h.yaw, h.roll * rolls);
    // the chest against the pelvis (by as much as makes it `turn[1]` the other way in the end), a moment after it; the head stays on the road
    const double chest = g.turn[1] * turns * cos(a - 0.12), tip = g.lean[0] + g.lean[1];
    p.spine(g.lean[1] - 3 * m.heavy + (runs ? 2 : 1) * cos(2 * a - 2 * TAU * S * 0.5), chest - h.yaw, -1.25 * h.roll * rolls);
    p.head(-tip * 0.78 + 4 * m.heavy + (runs ? 2 : 1.2) * cos(2 * a - 0.9), -chest * 0.94, 0.3 * h.roll * rolls);
    const auto swing = [&](double side) -> ArmPose {
      // the arm goes with the other leg: ahead as the other foot lands
      const auto go = [&](double by) { return 0.5 - 0.5 * side * cos(a - by); };
      const double less = 1 - 0.4 * m.old - 0.2 * m.heavy + 0.15 * m.young;
      const double arm = lerp(g.arm[1], g.arm[0], go(0.1)) * less, fore = go(0.42), hand = go(0.85);
      return {
        .raise = -90 + g.off + 8 * m.heavy, .swing = arm + tip * 0.9, .fwd = lerp(runs ? -4 : 0, g.inward, fore), .twist = runs ? 4.0 : -4.0,
        .elbow = lerp(g.elbow[1], g.elbow[0], fore) + 12 * m.old * (runs ? 0 : 1), .shrug = (runs ? 3 : 0) + 3 * (go(0) - 0.5),
        .wrist = {lerp(-4, runs ? 10 : 6, hand), 0, 0},
      };
    };
    p.arm(L, swing(1));
    p.arm(R, swing(-1));
    p.fingers(both, g.curl);
    const auto [ly, lz, lp] = step.foot(u);
    const auto [ry, rz, rp] = step.foot(u + 0.5);
    const double out = (runs ? 3 : 7) + 6 * m.heavy;
    p.foot(L, {.x = wide, .y = ly, .z = lz, .pitch = lp, .yaw = out});
    p.foot(R, {.x = -wide, .y = ry, .z = rz, .pitch = rp, .yaw = out});
  };
}

}  // namespace

PoseFn going(const Going& g) { return worn(g, legs(g)); }

Going fitted(const Going& g, double z) {
  const double far = (g.speed * g.down * g.time) / LEG, front = far * g.ahead, p = g.lean[0] * DEG;
  const auto at = [&](double gone, double pitch, double low) -> V2 {
    const double q = pitch * DEG;
    const bool up = pitch >= 0;
    const double y = up ? BALL_UP : 0, s = up ? BALL : -HEEL;
    const double ay = y + (ANKLE - y) * cos(q) + s * sin(q), az = gone + s + (ANKLE - y) * sin(q) - s * cos(q);
    const double dy = 1 + ANKLE + low - HIP_DOWN * cos(p) + HIP_DOWN - ay, dz = az - z + HIP_DOWN * sin(p), d = min(hyp(dy, dz), 0.985);
    const double thigh = atan2(dz, dy) + acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)), knee = PI - acos((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN));
    return {thigh / DEG, knee / DEG};
  };
  const auto [t0, k0] = at(front, g.heel[0], g.ride - g.sink);
  const auto [t1, k1] = at(front - far, g.heel[2], g.ride - 0.6 * g.sink);
  Going out = g;
  out.thigh[0] = t0, out.thigh[1] = t1, out.knee[0] = k0, out.knee[1] = k1;
  return out;
}

const List<Str>& GAIT_NAMES() {
  static const List<Str> names = [] {
    List<Str> all;
    for (const GaitAt& g : GAITS_AT) all.emplace_back(g.name);
    return all;
  }();
  return names;
}
const Named<Going>& GAIT() {
  static const Named<Going> all = [] {
    Named<Going> all;
    for (const GaitAt& g : GAITS_AT) all.emplace_back(Str(g.name), goingAt(g.way, g.speed));
    return all;
  }();
  return all;
}
const Named<ClipDef>& GAITS() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> all;
    for (const GaitAt& at : GAITS_AT) {
      const Going& g = GAIT().at(at.name);
      ClipDef def{.label = Str(at.label), .group = "Move", .duration = g.time, .loop = true, .speed = g.speed, .paced = true};
      if (at.way != Way::walk) def.fine = true;
      def.fn = going(g);
      all.emplace_back(Str(at.name), std::move(def));
    }
    return all;
  }();
  return all;
}

}  // namespace fx::anim
