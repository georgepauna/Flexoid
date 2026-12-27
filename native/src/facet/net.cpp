#include "net.h"

#include "../core/math.h"

namespace fx::facet {
namespace {
/** How many corners the nets of each kind have: on the three sides of the triangle beside the ends, and within. */
constexpr int CORNERS[4][4][4] = {{{1, 1, 0, 0}, {1, 1, 1, 0}, {0, 0, 1, 1}, {1, 0, 1, 0}}, {{1, 1, 1, 1}, {1, 2, 1, 0}, {1, 1, 0, 1}, {2, 1, 1, 0}}, {{1, 1, 2, 2}, {2, 1, 1, 2}, {1, 2, 2, 1}, {2, 2, 1, 1}}, {{2, 2, 2, 3}, {2, 3, 2, 3}, {3, 2, 2, 2}, {2, 2, 3, 3}}};
/** How far the small triangles differ, how much lighter or darker a line between two is, and how broad it is, a share of a side. */
constexpr double NET = 0.42, LINE = 0.4, THIN = 0.034;
/** Dabs to a side of each kind of net; and to a pixel of the picture on the right. */
constexpr double DABS[] = {25, 33, 40, 40}, FINE = 1.0 / 3;
/** Blots, and in them short dabs. */
constexpr double BLOT = 0.35, STREAK = 0.5;

double fract(double x) { return x - floor(x); }
double h(double a, double b) { const double k = fract((a * 0.1031 + 7.13) * (b * 0.1131 + 3.71)); return fract(k * (k + 33.33) * 17.17); }
/** Noise that keeps the four corners of the square it was last in: the next pixel is mostly in the same. */
struct Dry {
  double i = NAN, j = NAN, p = 0, q = 0, P = 0, Q = 0;
  double operator()(double x, double y) {
    const double a = floor(x), b = floor(y), u = smoothstep(0, 1, x - a), v = smoothstep(0, 1, y - b);
    if (a != i || b != j) i = a, j = b, p = h(a, b), q = h(a, b + 1), P = h(a + 1, b), Q = h(a + 1, b + 1);
    const double low = p + (P - p) * u, high = q + (Q - q) * u;
    return low + (high - low) * v - 0.5;
  }
};
struct Dabs {
  Dry blots, dry;
  double operator()(double x, double y) { const double blot = blots(x * 0.21 + 50, y * 0.13 + 50); return BLOT * blot + STREAK * dry(x + 1.5 * blot + 90, y * 0.45 + 90) * (1 + 1.6 * blot); }
};

using Small = std::array<V2, 3>;
/** The small triangles of a net, by corners in a triangle of sides 1 with its first side level: every three with no fourth in the circle through them. */
List<Small> net(const int (&many)[4], int n) {
  const double top = sqrt(3.0) / 2;
  const V2 ends[3] = {{0, 0}, {1, 0}, {0.5, top}};
  List<V2> at(ends, ends + 3);
  for (int k = 0; k < 3; k++) {
    const V2 &from = ends[k], &to = ends[(k + 1) % 3];
    for (int i = 1; i <= many[k]; i++) { const double u = (i + 0.5 * (chance(n, k, i, 1) - 0.5)) / (many[k] + 1); at.push_back({from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u}); }
  }
  for (int i = 0; i < many[3]; i++) {
    // (of some places by chance the one furthest from what is there)
    V2 best{0.5, 0.3};
    double far = -1;
    for (int k = 0; k < 10; k++) {
      const double v = chance(n, i, k, 2), u = chance(n, i, k, 3);
      const V2 p{u + v > 1 ? 1 - u + (1 - v) / 2 : u + v / 2, top * (u + v > 1 ? 1 - v : v)};
      double d = min(1.7 * p[1], 1.7 * (top * p[0] - p[1] / 2), 1.7 * (top * (1 - p[0]) - p[1] / 2));
      for (const V2& q : at) d = min(d, hyp(q[0] - p[0], q[1] - p[1]));
      if (d > far) far = d, best = p;
    }
    at.push_back(best);
  }
  List<Small> out;
  const int m = int(at.size());
  for (int i = 0; i < m; i++) for (int j = i + 1; j < m; j++) for (int k = j + 1; k < m; k++) {
    const V2 p = at[i], q = at[j], r = at[k];
    const double turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (abs(turn) < 1e-4) continue;
    const double pp = p[0] * p[0] + p[1] * p[1], qq = q[0] * q[0] + q[1] * q[1], rr = r[0] * r[0] + r[1] * r[1];
    const double x = (pp * (q[1] - r[1]) + qq * (r[1] - p[1]) + rr * (p[1] - q[1])) / (2 * turn), y = (pp * (r[0] - q[0]) + qq * (p[0] - r[0]) + rr * (q[0] - p[0])) / (2 * turn), R = hyp(p[0] - x, p[1] - y);
    bool none = true;
    for (int s = 0; s < m && none; s++) none = s == i || s == j || s == k || hyp(at[s][0] - x, at[s][1] - y) > R - 1e-9;
    if (none) out.push_back(turn > 0 ? Small{p, q, r} : Small{p, r, q});
  }
  return out;
}
List<uint8_t> drawn() {
  List<uint8_t> data(size_t(WIDE) * HIGH * 4);
  const auto put = [&](int x, int y, int k, double v) { data[(size_t(y) * WIDE + x) * 4 + k] = uint8_t(round(clamp(0.5 + 0.5 * v, 0, 1) * 255)); };
  for (int kind = 0; kind < 4; kind++)
    for (int which = 0; which < 4; which++) {
      const int n = kind * 4 + which;
      const List<Small> cells = net(CORNERS[kind][which], n);
      // (one after the other in the golden section: neighbours are seldom alike; and on the whole as light as it was)
      Doubles tone;
      double sum = 0, all = 0;
      for (size_t i = 0; i < cells.size(); i++) {
        const auto& [p, q, r] = cells[i];
        const double area = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
        tone.push_back(2 * fract(0.618034 * int(i) + chance(n, 5, 0, 4)) - 1);
        sum += tone[i] * area, all += area;
      }
      const double mean = sum / all;
      // of each side of each: how far within it a place is, as three numbers, a share of its length, and whether it is a lighter line (1), a darker one (-1) or none
      struct Side { double x, y, one, length, way; double within(double u, double v) const { return x * u + y * v + one; } };
      List<Side> sides;
      for (size_t i = 0; i < cells.size(); i++) for (int k = 0; k < 3; k++) {
        const V2 &p = cells[i][k], &q = cells[i][(k + 1) % 3];
        const double x = chance(int(i), k, n, 5);
        const bool rim = min(p[1] + q[1], 1.732 * p[0] - p[1] + (1.732 * q[0] - q[1]), 1.732 * (1 - p[0]) - p[1] + (1.732 * (1 - q[0]) - q[1])) < 1e-6;
        sides.push_back({p[1] - q[1], q[0] - p[0], (q[1] - p[1]) * p[0] - (q[0] - p[0]) * p[1], hyp(q[0] - p[0], q[1] - p[1]), rim ? 0.0 : x < 0.3 ? 1.0 : x < 0.5 ? -1.0 : 0.0});
      }
      const int X = (which & 1) * CELL, Y = (which >> 1) * CELL;
      const double span = CELL - 2 * EDGE, turn = 2.4 * n, cs = cos(turn), sn = sin(turn);
      Dabs dabs;
      for (int j = 0; j < CELL; j++)
        for (int i = 0; i < CELL; i++) {
          double sum = 0;
          for (int s = 0; s < 4; s++) {
            // (past the slope: the nearest place on it)
            double u = max(0.0, (i + 0.25 + 0.5 * (s & 1) - EDGE) / span), v = max(0.0, (j + 0.25 + 0.5 * (s >> 1) - EDGE) / span);
            const double over = (u + v - 1) / 2;
            if (over > 0) u = clamp(u - over, 0, 1), v = 1 - u;
            const double x = u + v / 2, y = v * 0.8660254037844386;
            size_t at = 0;
            double most = -1;
            for (size_t k = 0; k < cells.size(); k++) {
              const double a = sides[k * 3].within(x, y);
              if (!(a > most)) continue;
              const double least = min(a, sides[k * 3 + 1].within(x, y), sides[k * 3 + 2].within(x, y));
              if (least > most) most = least, at = k;
            }
            sum += NET * (tone[at] - mean);
            for (size_t o = at * 3; o < at * 3 + 3; o++) if (sides[o].way != 0) sum += LINE * sides[o].way * (1 - smoothstep(0, THIN, sides[o].within(x, y) / sides[o].length));
          }
          const double x = (i + 0.5 - EDGE) / span, y = (j + 0.5 - EDGE) / span, dx = (x + y / 2) * DABS[kind], dy = 0.866 * y * DABS[kind];
          put(X + i, Y + j, kind, sum / 4 + dabs(dx * cs - dy * sn + 61 * n, dx * sn + dy * cs + 37 * n));
        }
    }
  for (int k = 0; k < 4; k++) {
    Dabs dabs;
    for (int j = 0; j < HIGH; j++) for (int i = 0; i < HIGH; i++) put(2 * CELL + i, j, k, dabs(i * FINE + 100 * k, j * FINE));
  }
  return data;
}
}  // namespace

const List<uint8_t>& netPicture() { static const List<uint8_t> kept = drawn(); return kept; }

}  // namespace fx::facet
