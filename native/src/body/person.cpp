#include "person.h"

#include "../core/math.h"

namespace fx::body {
namespace {
double ss(double a, double b, double x) { return smoothstep(a, b, x); }
double sq(double x) { return pow(x, 2); }
double bell(double x, double sx, double y, double sy) { return exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy)); }
/** How far a place is to the side of a line from (x0, y0) to (x1, y1), over 0 to its outside, and how far along it, 0..1. */
V2 beside(double x, double y, double x0, double y0, double x1, double y1) {
  const double dx = x1 - x0, dy = y1 - y0, l = sqrt(dx * dx + dy * dy), t = ((x - x0) * dx + (y - y0) * dy) / (l * l);
  return {((x - x0) * -dy + (y - y0) * dx) / l, t};
}
}  // namespace

double flesh(double ax, double y, double turn, const Marks& m) {
  const auto& [xc, ye, w, hl, ym, wm, yN, noseW, hard, aged, round, cheeks] = m;
  const double lean = 1 - round;
  double d = 0;
  // the fat of the cheek, under the eye and out over the bone; it ends inward and down in the fold beside the mouth
  const auto [f, t] = beside(ax, y, 0.0165 * noseW, yN + 0.0085, wm + 0.0075, ym - 0.004);
  const double fold = ss(-0.05, 0.22, t) * (1 - ss(0.72, 1.15, t));
  d += 0.0021 * bell(ax - 0.0345, 0.0125, y - (ye - 0.0275), 0.0125) * lerp(1, 0.7, hard);
  d += (0.0008 + 0.0011 * aged + 0.0004 * hard) * lean * fold * ss(-0.0016, 0.003, f) * exp(-max(0, f) / 0.012);
  d -= (0.00035 + 0.0008 * aged) * lean * fold * exp(-sq(f / 0.0016));
  // the trough that runs down and out from the inner corner of the eye, and over it the little roll of the lower lid
  const auto [g, s] = beside(ax, y, xc - 0.9 * w, ye - hl - 0.0025, xc + 0.35 * w, ye - hl - 0.0118);
  const double along = ss(-0.1, 0.15, s) * (1 - ss(0.75, 1.3, s));
  d -= (0.0009 + 0.0009 * aged) * lean * along * exp(-sq(g / 0.0028));
  d += (0.0005 + 0.0008 * aged) * bell(ax - xc, 0.85 * w, y - (ye - hl - 0.004), 0.0026);
  // the muscle at each corner of the mouth, and the shade under it down to the chin
  d += 0.0013 * bell(ax - wm - 0.0052, 0.0045, y - ym - 0.0005, 0.007);
  d -= (0.0009 + 0.0008 * aged) * bell(ax - wm + 0.0005, 0.004, y - (ym - 0.0095), 0.0065);
  // the chin of a man is a square of two halves, a woman's one ball
  d += 0.0013 * hard * bell(ax - 0.0105, 0.0065, y - 0.0125, 0.0085) - 0.0004 * hard * bell(ax, 0.003, y - 0.011, 0.007);
  // the cheek between the bone and the jaw is let in, and the muscle that shuts the jaw stands behind it
  d -= 0.0018 * lean * clamp(1.4 - 0.9 * cheeks, 0, 1) * lerp(0.6, 1, hard) * bell(ax - 0.047, 0.011, y - 0.058, 0.016);
  d += lerp(0.0006, 0.0022, hard) * exp(-sq((turn - 74) / 13) - sq((y - 0.042) / 0.018));
  // the two bosses of the forehead and the temple beside them
  d += 0.0009 * bell(ax - 0.027, 0.016, y - (ye + 0.052), 0.016);
  d -= 0.0014 * lean * exp(-sq((turn - 63) / 10) - sq((y - ye - 0.026) / 0.018));
  return d;
}

}  // namespace fx::body
