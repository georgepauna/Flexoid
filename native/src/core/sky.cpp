#include "sky.h"

namespace fx {

void skyShade(const List<Geometry*>& all, const List<Geometry*>& lit, const V3& lo, const V3& hi, double K, const List<Geometry*>& sheer) {
  const double V = 0.0035 * K;
  const int nx = int(ceil((hi[0] - lo[0]) / V)), ny = int(ceil((hi[1] - lo[1]) / V)), nz = int(ceil((hi[2] - lo[2]) / V));
  std::vector<uint8_t> grid(size_t(nx) * ny * nz);
  const auto within = [&](double x, double y, double z) { return x > lo[0] && y > lo[1] && z > lo[2] && x < hi[0] && y < hi[1] && z < hi[2]; };
  // (hair first: a cell that something solid is in as well is solid)
  List<Geometry*> sorted = all;
  std::stable_sort(sorted.begin(), sorted.end(), [&](Geometry* a, Geometry* b) { return includes(sheer, a) && !includes(sheer, b); });
  for (Geometry* g : sorted) {
    const uint8_t is = includes(sheer, g) ? 2 : 1;
    const Doubles p(g->position.begin(), g->position.end());
    const auto& ix = g->index;
    for (size_t t = 0; t < ix.size(); t += 3) {
      const size_t a = size_t(ix[t]) * 3, b = size_t(ix[t + 1]) * 3, c = size_t(ix[t + 2]) * 3;
      if (!within(p[a], p[a + 1], p[a + 2]) || !within(p[b], p[b + 1], p[b + 2]) || !within(p[c], p[c + 1], p[c + 2])) continue;
      // (a single hair keeps no light off)
      const double ax = p[b] - p[a], ay = p[b + 1] - p[a + 1], az = p[b + 2] - p[a + 2], bx = p[c] - p[a], by = p[c + 1] - p[a + 1], bz = p[c + 2] - p[a + 2];
      const double e1 = hypot(ax, ay, az), e2 = hypot(bx, by, bz);
      if (hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) < 0.0005 * K * max(e1, e2)) continue;
      // every triangle, a point to a cell
      const int n = int(max(1.0, ceil(max(e1, e2) / V)));
      for (int i = 0; i <= n; i++)
        for (int j = 0; j <= n - i; j++) {
          const double u = double(i) / n, v = double(j) / n, w = 1 - u - v;
          const double cell = (floor((p[a] * w + p[b] * u + p[c] * v - lo[0]) / V) * ny + floor((p[a + 1] * w + p[b + 1] * u + p[c + 1] * v - lo[1]) / V)) * nz + floor((p[a + 2] * w + p[b + 2] * u + p[c + 2] * v - lo[2]) / V);
          if (cell >= 0 && cell < double(grid.size())) grid[size_t(cell)] = is;
        }
    }
  }
  // even directions over a ball; those behind a surface are left out, and the rest count by how square they come to it
  constexpr int RAYS = 72;
  std::array<V3, RAYS> D;
  for (int i = 0; i < RAYS; i++) {
    const double y = 1 - (2 * (i + 0.5)) / RAYS, r = sqrt(1 - y * y), a = i * 2.399963;
    D[i] = {r * cos(a), y, r * sin(a)};
  }
  for (Geometry* g : lit) {
    const Floats &p = g->position, &n = g->normal;
    std::vector<uint8_t> out(p.size() / 3);
    for (size_t i = 0; i < out.size(); i++) {
      const double x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], c = n[i * 3 + 2];
      if (!within(x, y, z)) continue;
      double sum = 0, met = 0;
      for (const auto& [dx, dy, dz] : D) {
        const double cos = dx * a + dy * b + dz * c;
        if (cos < 0.08) continue;
        // (the sky is brighter than the floor)
        const double w = cos * (0.75 + 0.35 * dy);
        sum += w;
        // (clear of the cells its own surface lies in)
        const double from = (1.3 + 0.9 / max(0.35, cos)) * V;
        double qx = (x + a * 1.1 * V + dx * from - lo[0]) / V, qy = (y + b * 1.1 * V + dy * from - lo[1]) / V, qz = (z + c * 1.1 * V + dz * from - lo[2]) / V;
        for (int s = 0; s < 34; s++) {
          if (qx < 0 || qy < 0 || qz < 0 || qx >= nx || qy >= ny || qz >= nz) break;
          const int is = grid[(size_t(qx) * ny + size_t(qy)) * nz + size_t(qz)];
          if (is) {
            // (what is a hand's breadth off keeps less from it than what touches)
            met += w * (1 - (0.45 * s) / 34) * (is > 1 ? 0.6 : 1);
            break;
          }
          qx += dx, qy += dy, qz += dz;
        }
      }
      out[i] = uint8_t(round(255 * min(1.0, met / max(1e-6, sum))));
    }
    g->shade = std::move(out);
  }
}

}  // namespace fx
