#include "flesh.h"

#include "textures.h"

namespace fx {

namespace {
constexpr int S = 512;

double hit(double x, double y, double k) {
  const double v = sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return v - floor(v);
}

/** How far the nearest and the next nearest of one jittered point to each of n × n cells are, in cells, and a number of the nearest's own. */
struct Near { double a = 9, b = 9, id = 0; };
Near near(double u, double v, int n, double k) {
  const double x = u * n, y = v * n;
  const int ix = toInt(floor(x)), iy = toInt(floor(y));
  Near o;
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++) {
      const int cx = (ix + i + n) % n, cy = (iy + j + n) % n;
      const double dx = ix + i + 0.15 + 0.7 * hit(cx, cy, k) - x, dy = iy + j + 0.15 + 0.7 * hit(cx, cy, k + 1) - y, d = sqrt(dx * dx + dy * dy);
      if (d < o.a) o.b = o.a, o.a = d, o.id = hit(cx, cy, k + 2);
      else if (d < o.b) o.b = d;
    }
  return o;
}

Texture madePores() {
  Floats h(S * S), pit(S * S);
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      const double u = double(x) / S, v = double(y) / S;
      const Near plate = near(u, v, 34, 1), fold = near(u, v, 15, 5), pore = near(u, v, 17, 9);
      const double line = max(0.0, 1 - (plate.b - plate.a) / 0.24), deep = max(0.0, 1 - (fold.b - fold.a) / 0.13);
      const double r = pore.a / (0.1 + 0.13 * pore.id), hole = r < 1 ? pow(1 - r * r, 2) : 0;
      h[y * S + x] = float(0.3 * plate.id - 0.45 * line - 0.6 * deep - (0.9 + 1.3 * pore.id) * hole);
      pit[y * S + x] = float(min(1.0, 0.16 * line + 0.2 * deep + 0.85 * hole));
    }
  double mean = 0;
  for (const float v : pit) mean += double(v) / (S * S);
  const auto at = [&](int x, int y) -> double { return h[((y + S) % S) * S + ((x + S) % S)]; };
  const auto byte = [](double v) { return static_cast<uint8_t>(max(0.0, min(255.0, round(v)))); };
  const auto t = std::make_shared<DataTexture>();
  t->width = t->height = S;
  t->data.reserve(S * S * 4);
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      t->data.push_back(byte(127.5 + 150 * (at(x + 1, y) - at(x - 1, y))));
      t->data.push_back(byte(127.5 + 150 * (at(x, y + 1) - at(x, y - 1))));
      t->data.push_back(byte(127.5 + 255 * (pit[y * S + x] - mean)));
      t->data.push_back(255);
    }
  return t;
}
}  // namespace

Texture poreTile() {
  static const Texture pores = madePores();
  return pores;
}

Floats flowing(const Geometry& geometry) {
  const Floats &P = geometry.position, &T = geometry.uv;
  const auto& I = geometry.index;
  Floats out(P.size());
  for (size_t t = 0; t < I.size(); t += 3) {
    const uint32_t a = I[t], b = I[t + 1], c = I[t + 2];
    const double u1 = double(T[b * 2]) - T[a * 2], v1 = double(T[b * 2 + 1]) - T[a * 2 + 1], u2 = double(T[c * 2]) - T[a * 2], v2 = double(T[c * 2 + 1]) - T[a * 2 + 1];
    const double d = u1 * v2 - u2 * v1;
    if (abs(d) < 1e-12) continue;
    V3 f;
    for (int k = 0; k < 3; k++) f[k] = ((double(P[c * 3 + k]) - P[a * 3 + k]) * u1 - (double(P[b * 3 + k]) - P[a * 3 + k]) * u2) / d;
    const double l = either(hypot(f[0], f[1], f[2]), 1);
    for (const uint32_t v : {a, b, c}) for (int k = 0; k < 3; k++) out[v * 3 + k] = float(out[v * 3 + k] + f[k] / l);
  }
  return out;
}

}  // namespace fx
