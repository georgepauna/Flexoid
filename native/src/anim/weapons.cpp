#include "weapons.h"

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

}  // namespace fx::anim
