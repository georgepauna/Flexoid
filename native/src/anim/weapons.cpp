#include "weapons.h"

#include "../props/arms.h"
#include "living.h"
#include "story.h"

#include <array>

namespace fx::anim {

Fn<double(double)> through(List<V2> keys) {
  const int n = static_cast<int>(keys.size());
  List<double> slope, speed;
  for (int i = 1; i < n; i++) slope.push_back((keys[i][1] - keys[i - 1][1]) / (keys[i][0] - keys[i - 1][0]));
  // (the speed at a key: what the ways before and after it agree on, none where they do not)
  for (int i = 0; i < n; i++) {
    if (i == 0 || i == n - 1 || slope[i - 1] * slope[i] <= 0) { speed.push_back(0); continue; }
    const double a = slope[i - 1], b = slope[i], ha = keys[i][0] - keys[i - 1][0], hb = keys[i + 1][0] - keys[i][0];
    speed.push_back((3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b));
  }
  return [=](double t) {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    int i = 0;
    while (t >= keys[i + 1][0]) i++;
    const double h = keys[i + 1][0] - keys[i][0], k = (t - keys[i][0]) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * keys[i][1] + (k3 - 2 * k2 + k) * h * speed[i] + (3 * k2 - 2 * k3) * keys[i + 1][1] + (k3 - k2) * h * speed[i + 1];
  };
}

namespace {

V3 way(const V3& v) {
  const double l = either(hyp(v[0], v[1], v[2]), 1);
  return {v[0] / l, v[1] / l, v[2] / l};
}
struct Three {
  std::array<Fn<double(double)>, 3> of;
  V3 operator()(double t) const { return {of[0](t), of[1](t), of[2](t)}; }
};
template <class At> Three three(const List<Station>& stations, const At& at) {
  Three out;
  for (int c = 0; c < 3; c++) {
    List<V2> keys;
    for (size_t i = 0; i < stations.size(); i++) keys.push_back({stations[i].t, at(i)[c]});
    out.of[c] = through(keys);
  }
  return out;
}

}  // namespace

Fn<Struck(double)> blow(const List<Station>& stations) {
  V3 elbow{-0.6, -1, -0.4};
  for (const Station& s : stations) if (s.elbow) { elbow = *s.elbow; break; }
  List<V3> poles;
  for (const Station& s : stations) poles.push_back(elbow = s.elbow ? *s.elbow : elbow);
  const Three fist = three(stations, [&](size_t i) { return stations[i].fist; }), blade = three(stations, [&](size_t i) { return way(stations[i].blade); });
  const Three edge = three(stations, [&](size_t i) { return way(stations[i].edge); }), pole = three(stations, [&](size_t i) { return poles[i]; });
  return [=](double t) { return Struck{fist(t), way(blade(t)), way(edge(t)), pole(t)}; };
}

void strikes(Pose& p, Hand side, const Struck& b, double mix) {
  const double s = side == L ? 1 : -1;
  p.reachOver(side, {.at = {s * b.fist[0], b.fist[1], b.fist[2]}, .space = "body", .point = "grip", .elbow = V3{s * b.elbow[0], b.elbow[1], b.elbow[2]}, .mix = mix});
  p.grip(side, {.up = b.blade, .fwd = b.edge, .mix = mix, .firm = true});
}

// ---- the stances that carry one ------------------------------------------------------------------------------------------------
//
// A weapon that is out and not in use: what a figure stands with between two fights and goes about with, laid over any gait
// as a gesture (one arm, or both). The thing keeps its place by the body and swings with nothing: an arm that swung with it
// would have a blade through a leg. All the living is in the trunk, the head and the free arm.

namespace {

/** A one-handed weapon drawn and low: the fist by the hip and off it, the thing out ahead and down, a little to its own side, clear of a knee that comes up. */
constexpr Struck LOW_BLADE{.fist = {-0.31, -0.37, 0.11}, .blade = {-0.2, -0.3, 0.93}, .edge = {0, -0.95, -0.3}, .elbow = {-0.45, -0.3, -1}};
/** A shield on its arm: the forearm level and out from the ribs, the board to that side and a little ahead. */
constexpr Struck ON_ARM{.fist = {0.38, -0.19, 0.2}, .blade = {0.04, 1, 0.02}, .edge = {0.9, -0.04, 0.44}, .elbow = {0.3, -1, -0.5}};
/** A staff upright at the side, its foot off the ground by a hand or two and out ahead, clear of a leg that goes sideways. */
constexpr Struck UPRIGHT{.fist = {-0.38, -0.17, 0.34}, .blade = {0.13, 1, -0.1}, .edge = {-0.65, -0.05, 0.75}, .elbow = {-0.6, -1, -0.4}};
/** A two-handed weapon over the shoulder of the hand that leads, both fists on the haft before the breast. */
constexpr Struck SHOULDERED{.fist = {-0.11, 0.04, 0.33}, .blade = {-0.32, 0.72, -0.62}, .edge = {-0.1, 0.62, 0.78}, .elbow = {-0.8, -1, -0.2}};
/** A crossbow across the body, both hands on it, its nose down and ahead and to the other side: clear of the knees, and level in one move. */
constexpr Struck LOW_BOW{.fist = {-0.18, -0.1, 0.2}, .blade = {0.12, 0.95, 0.2}, .edge = {0.5, -0.14, 0.85}, .elbow = {-0.9, -0.8, -0.3}};

/** Carried so by somebody who waits: `lean` is the side the thing draws the trunk off (+ to the left), `bent` the elbow of an arm that has nothing to do. */
template <class At> PoseFn carries(const At& at, double lean, double bent = 30) {
  return [=, look = looks(5, {{0.8, -14, -2}, {2.3, 11, 1}, {3.7, 0, 0}}), weight = shifts(5, {{0.6, 0.4}, {2.9, -0.25}})](Pose& p, double, double u) {
    const double a = 0.5 + 0.5 * breath(u, 1);
    stand(p);
    p.hips(0, -0.036 - 0.003 * a, 0, 1, 0, 0);
    shiftWith(p, weight(u), 0.01);
    p.spine(2 + 0.7 * a, 0, lean);
    p.head(-1, 0, -lean * 0.7);
    for (const Hand side : {L, R}) p.arm(side, rest({.raise = REST.raise + 1.4 * a, .elbow = bent}));
    at(p, a);
    lookWith(p, look(u), 0.22, 0);
  };
}
/** Up and down with the breath, by some millimetres: a fist that is held still is held by nobody. */
Struck breathed(Struck s, double a) {
  s.fist[1] += 0.006 * a, s.fist[2] += 0.002 * a;
  return s;
}
/** One arm that carries it, its fist closed. */
auto oneArm(Hand side, const Struck& how) {
  return [=](Pose& p, double a) { strikes(p, side, breathed(how, a)), p.fingers(side, 1); };
}

}  // namespace

const Named<ClipDef>& WEAPONS() {
  static const Named<ClipDef> defs = [] {
    Named<ClipDef> d;
    d["CarryBlade"] = {.label = "Carry a weapon low", .group = "Fight", .duration = 5, .loop = true, .fn = carries(oneArm(R, LOW_BLADE), 1, 26), .body = 0};
    d["CarryShield"] = {.label = "Carry a shield", .group = "Fight", .duration = 5, .loop = true, .fn = carries(oneArm(L, ON_ARM), -2, 26), .body = 0};
    d["CarryStaff"] = {.label = "Carry a staff", .group = "Fight", .duration = 5, .loop = true, .fn = carries(oneArm(R, UPRIGHT), 1, 28), .body = 0};
    d["CarryGreat"] = {.label = "Carry over the shoulder, in both hands", .group = "Fight", .duration = 5, .loop = true, .sized = true,
      .fn = carries([](Pose& p, double a) {
        const Struck b = breathed(SHOULDERED, a);
        Struck second = b;
        const V3 along = way(b.blade);
        const double l = SECOND / p.size;
        for (int i = 0; i < 3; i++) second.fist[i] = b.fist[i] - l * along[i];
        second.elbow = {0.6, -1, 0};
        strikes(p, R, b), strikes(p, L, second);
        p.fingers(both, 1);
      }, 0), .body = 0};
    d["CarryCrossbow"] = {.label = "Carry a crossbow", .group = "Ranged", .duration = 5, .loop = true, .sized = true,
      .fn = carries([](Pose& p, double a) {
        Struck b = breathed(LOW_BOW, a);
        const V3 f = way(b.edge);
        const double across = b.blade[0] * f[0] + b.blade[1] * f[1] + b.blade[2] * f[2];
        const V3 u = b.blade = way({b.blade[0] - across * f[0], b.blade[1] - across * f[1], b.blade[2] - across * f[2]});
        strikes(p, R, b);
        // (the other hand under the tiller, where a long gun has it: the palm up round it from below)
        V3 at;
        for (int i = 0; i < 3; i++) at[i] = b.fist[i] + (u[i] * props::RIFLE.fore[1] + f[i] * props::RIFLE.fore[2] * 0.9) / p.size;
        p.reachOver(L, {.at = at, .space = "body", .point = "grip", .along = f, .elbow = V3{0.5, -1, 0}, .roll = 60.0});
        p.fingers(R, 0.9, 0.2).fingers(L, 0.72);
      }, 0), .body = 0};
    return d;
  }();
  return defs;
}

}  // namespace fx::anim
