#include "folds.h"

#include "../core/math.h"

namespace fx::parts::folds {

namespace {
Folds folds(const List<int>& broad) {
  Folds f;
  for (const int w : broad) f.cols += w;
  for (const int w : broad) {
    const int top = toInt(round(0.6 * w));
    for (int k = 0; k < w; k++) {
      f.crest.push_back(k <= top ? double(k) / top : double(w - k) / (w - top));
      f.out.push_back((f.crest.back() * w * int(broad.size())) / f.cols);
    }
  }
  return f;
}
constexpr double OFF = 0.024;
}  // namespace

const Folds& CLOSE() { static const Folds f = folds({7, 5, 8, 6, 5, 8, 6, 4, 7, 6, 8, 5, 7, 8}); return f; }
const Folds& FULL() { static const Folds f = folds({5, 4, 7, 5, 6, 4, 6, 5, 7, 4, 5, 6, 5, 7, 4, 6, 5, 6, 4, 7}); return f; }
const Folds& SLEEVE() { static const Folds f = folds({6, 5, 7, 6, 5, 7}); return f; }

double foldAt(const Doubles& of, double theta) {
  const int n = int(of.size());
  const double u = (theta / TAU - floor(theta / TAU)) * n, f = u - floor(u);
  const int i = toInt(floor(u)) % n;
  return of[i] + (of[(i + 1) % n] - of[i]) * f;
}
double deep(double belt, double y) { return pow(clamp((belt - y) / (belt - 0.1), 0, 1), 0.6); }
double hollow(double k, double crest) { return 1 - 0.62 * k * (1 - crest) + 0.1 * k * crest; }
double sleeve(double off, double theta) { return off > OFF ? off - min(0.026, 0.5 * (off - OFF)) * (1 - foldAt(SLEEVE().crest, theta)) : off; }
double wide(double off) { return clamp((off - OFF) / 0.03, 0, 1); }

}  // namespace fx::parts::folds
