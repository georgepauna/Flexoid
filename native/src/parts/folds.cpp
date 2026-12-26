#include "folds.h"

#include <map>
#include <mutex>

#include "../core/math.h"
#include "../facet/cut.h"

namespace fx::parts::folds {

const Folds& folds(int n, bool round) {
  // (a node of a map stays where it is when others come)
  static std::map<int, Folds> kept;
  static std::mutex one;
  const std::lock_guard lock(one);
  const auto [at, made] = kept.try_emplace(round ? n : -n);
  Folds& f = at->second;
  if (!made) return f;
  f.n = n, f.round = round;
  for (int i = 0; i < n; i++) {
    const auto c = [&](int k) { return facet::chance(i, n, k, 21); };
    const auto add = [&](std::initializer_list<double> six) { f.of.insert(f.of.end(), six); };
    add({i + 0.5 + 0.4 * (c(1) - 0.5), 0.7 * (c(2) - 0.5), 0.01 + 0.3 * c(3), 0.62 + 0.7 * c(4), (c(5) < 0.22 ? -1 : 1) * (0.8 + 0.2 * c(6)), 0.34 + 0.2 * c(7)});
    add({i + 1 + 0.4 * (c(8) - 0.5), 0.5 * (c(9) - 0.5), 0.36 + 0.34 * c(10), 0.8 + 0.5 * c(11), c(12) < 0.3 ? 0 : 0.55 + 0.25 * c(13), 0.2 + 0.14 * c(14)});
  }
  return f;
}

double foldAt(const Folds& f, double u, double v) {
  const int n = f.n, i = toInt(floor(u));
  double sum = 0;
  for (int k = i - 1; k <= i + 1; k++) {
    if (!f.round && (k < 0 || k >= n)) continue;
    const int m = ((k % n) + n) % n;
    for (const double* a = f.of.data() + m * 12; a < f.of.data() + m * 12 + 12; a += 6) {
      const double t = (v - a[2]) / (a[3] - a[2]);
      if (t <= 0 || t >= 1 || a[4] == 0) continue;
      const double x = (u - (k - m) - a[0] - a[1] * (t - 0.4)) / (a[5] * (0.3 + 0.7 * pow(t, 0.7)));
      if (x <= -1 || x >= 1) continue;
      sum -= a[4] * sin(PI * x) * min(1, 9 * t, 5 * (1 - t)) * 1.25;
    }
  }
  return clamp(sum, -1, 1);
}
double down(double belt, double y) { return clamp((belt - y) / (belt - 0.1), 0, 1); }
double across(int n, double theta) { return (theta / TAU) * n; }
double stands(double f) { return 0.5 + 0.5 * f; }
double shade(double f, double much) { return 1 + much * (f > 0 ? 0.4 : 0.56) * f; }
constexpr double OFF = 0.024;
double sleeve(double off, double theta, double v) { return off > OFF ? off - min(0.014, 0.4 * (off - OFF)) * (1 - stands(foldAt(folds(SLEEVE), across(SLEEVE, theta), v))) : off; }
double wide(double off) { return smoothstep(OFF, OFF + 0.03, off); }

}  // namespace fx::parts::folds
