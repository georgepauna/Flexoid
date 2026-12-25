#include "paint.h"

namespace fx::animals {

RGB rgb(std::string_view hex) {
  Str h(startsWith(hex, "#") ? hex.substr(1) : hex);
  if (h.size() == 3) h = {h[0], h[0], h[1], h[1], h[2], h[2]};
  const long n = std::strtol(h.c_str(), nullptr, 16);
  return {double((n >> 16) & 255) / 255, double((n >> 8) & 255) / 255, double(n & 255) / 255};
}
Str hexOf(const RGB& c) {
  Str s = "#";
  for (const double v : c) { const int n = static_cast<int>(round(clamp(v, 0, 1) * 255)); s += "0123456789abcdef"[n >> 4], s += "0123456789abcdef"[n & 15]; }
  return s;
}

double Spot::from(const List<V3>& line, bool mirrored) const {
  double m = INF;
  const double x = mirrored ? abs(this->x) : this->x;
  for (size_t i = 0; i + 1 < line.size(); i++) {
    const V3 &a = line[i], &b = line[i + 1];
    const double dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / either(dx * dx + dy * dy + dz * dz, 1), 0, 1);
    m = min(m, hyp(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t));
  }
  return m;
}

namespace {
double h3(double x, double y, double z, double s) {
  uint32_t h = toUint(x) * 0x8da6b343u ^ toUint(y) * 0xd8163841u ^ toUint(z) * 0xcb1ab31fu ^ toUint(s + 1) * 0x9e3779b1u;
  h ^= h >> 15;
  h *= 0x2c1b3c6du;
  h ^= h >> 12;
  return h / 4294967296.0;
}
}  // namespace

double noise(double x, double y, double z, double size, double seed) {
  x /= size; y /= size; z /= size;
  // (written out: it is asked a few million times for one coat)
  const double i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), w = c * c * (3 - 2 * c);
  const double p0 = h3(i, j, k, seed), p1 = h3(i + 1, j, k, seed), p2 = h3(i, j + 1, k, seed), p3 = h3(i + 1, j + 1, k, seed), q0 = h3(i, j, k + 1, seed), q1 = h3(i + 1, j, k + 1, seed), q2 = h3(i, j + 1, k + 1, seed), q3 = h3(i + 1, j + 1, k + 1, seed);
  const double r0 = p0 + (p1 - p0) * u, r1 = p2 + (p3 - p2) * u, s0 = q0 + (q1 - q0) * u, s1 = q2 + (q3 - q2) * u, m0 = r0 + (r1 - r0) * v, m1 = s0 + (s1 - s0) * v;
  return m0 + (m1 - m0) * w;
}
double cloud(double x, double y, double z, double size, double seed) { return 0.55 * noise(x, y, z, size, seed) + 0.3 * noise(x, y, z, size * 0.47, seed + 11) + 0.15 * noise(x, y, z, size * 0.21, seed + 23); }
Cell cells(double x, double y, double z, double size, double seed, double jitter) {
  x /= size; y /= size; z /= size;
  const double i = floor(x), j = floor(y), k = floor(z);
  Cell n;
  n.d = n.d2 = 9;
  for (int a = -1; a <= 1; a++)
    for (int b = -1; b <= 1; b++)
      for (int c = -1; c <= 1; c++) {
        const double u = i + a, v = j + b, w = k + c, px = u + 0.5 + (h3(u, v, w, seed) - 0.5) * jitter - x, py = v + 0.5 + (h3(u, v, w, seed + 7) - 0.5) * jitter - y, pz = w + 0.5 + (h3(u, v, w, seed + 13) - 0.5) * jitter - z, d = sqrt(px * px + py * py + pz * pz);
        if (d < n.d) n = {d, n.d, h3(u, v, w, seed + 29), px, py, pz};
        else if (d < n.d2) n.d2 = d;
      }
  return n;
}
double spots(const Spot& p, double size, double fill, double seed, double soft) {
  const double w = size * 0.3;
  const Cell c = cells(p.x + (noise(p.x, p.y, p.z, w, seed + 3) - 0.5) * w * 0.7, p.y + (noise(p.x, p.y, p.z, w, seed + 5) - 0.5) * w * 0.7, p.z, size, seed);
  return 1 - edge(c.d, fill * (0.65 + 0.7 * c.id), soft);
}
V2 rosettes(const Spot& p, double size, double seed) {
  const double w = size * 0.35;
  const Cell c = cells(p.x + (noise(p.x, p.y, p.z, w, seed + 3) - 0.5) * w, p.y + (noise(p.x, p.y, p.z, w, seed + 5) - 0.5) * w, p.z, size, seed, 0.7);
  const double r = 0.4 * (0.8 + 0.35 * c.id), d = c.d, a = atan2(c.y + c.x, c.z) + c.id * 6, gaps = edge(0.5 + 0.5 * sin(a * 3 + c.id * 9), 0.22, 0.2);
  return {(1 - edge(d, r, 0.05)) * edge(d, r * 0.55, 0.05) * gaps, 1 - edge(d, r * 0.55, 0.05)};
}
double patches(const Spot& p, double size, double much, double seed, double soft) {
  const double v = cloud(p.x, p.y, p.z, size, seed);
  return edge(v, 0.5 + (0.5 - much) * 0.42, soft);
}
double stripes(const Spot& p, double v, double gap, double fill, double wild, double seed, double soft) {
  if (fill <= 0) return 0;
  const double w = (noise(p.x, p.y, p.z, gap * 2.6, seed) - 0.5) * wild * 2 + (noise(p.x, p.y, p.z, gap * 0.9, seed + 4) - 0.5) * wild * 0.5, u = v / gap + w, f = abs(u - floor(u) - 0.5) * 2;
  return 1 - edge(f, fill, soft);
}
double strokes(const Spot& p, double len, double gap, double much, double seed) {
  // (the lanes are the form's meridians, so that over its rounded end they run together as a whorl does, and not in rings)
  const double lane = ((p.round + 180) * PI * max(0.02, p.girth)) / 180 / gap + (noise(p.x, p.y, p.z, len * 1.4, seed + 1) - 0.5) * 2.4, i = floor(lane), v = (p.along + p.past) / len + h3(i, 3, p.side + 2, seed) * 7, j = floor(v), f = v - j;
  if (h3(i, j, p.side + 5, seed + 2) > much) return 0;
  // thick at its root, and out to a point
  const double w = 0.42 * pow(sin(PI * pow(clamp(f * 1.15, 0, 1), 0.6)), 0.8), off = abs(lane - i - 0.5);
  return 1 - smoothstep(w * 0.55, w, off);
}

// ---- the coat's own texture --------------------------------------------------------------------------------------------------------------------
Atlas layOut(const FleshMesh& m, int size, const Fn<double(double x, double y, double z)>& fine) {
  const int nt = static_cast<int>(m.idx.size() / 3), nv = static_cast<int>(m.pos.size() / 3);
  const Floats &P = m.pos, &N = m.nor;
  std::vector<uint8_t> dir(nt);
  for (int t = 0; t < nt; t++) {
    double x = 0, y = 0, z = 0;
    for (int k = 0; k < 3; k++) { const int v = m.idx[t * 3 + k] * 3; x += N[v], y += N[v + 1], z += N[v + 2]; }
    const double a = abs(x) * 1.1, b = abs(y), c = abs(z);
    dir[t] = a >= b && a >= c ? (x > 0 ? 0 : 1) : b >= c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
  }
  // which triangles lie beside which
  List<int> beside(nt * 3, -1);
  std::unordered_map<uint64_t, int> edges;
  edges.reserve(nt * 2);
  for (int t = 0; t < nt; t++) for (int k = 0; k < 3; k++) {
    const uint64_t a = m.idx[t * 3 + k], b = m.idx[t * 3 + (k + 1) % 3];
    const auto [e, first] = edges.try_emplace(std::min(a, b) * nv + std::max(a, b), t * 3 + k);
    if (!first) beside[t * 3 + k] = e->second / 3, beside[e->second] = t;
  }
  // (what stands in front of itself, a leg before the belly, would lie on it in the texture: a piece takes no triangle
  // where it has one already at another depth, and that one begins a piece of its own)
  const int step = max(1, nt / 400);
  double length = 0;
  int many = 0;
  for (int t = 0; t < nt; t += step, many++) { const int a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3; length += hypot(double(P[a]) - P[b], double(P[a + 1]) - P[b + 1], double(P[a + 2]) - P[b + 2]); }
  Floats mid(nt * 3);
  const double side = many / max(1e-6, 1.3 * length);
  for (int t = 0; t < nt * 3; t++) { const int v = m.idx[t] * 3, o = t / 3 * 3; for (int c = 0; c < 3; c++) mid[o + c] = float(mid[o + c] + double(P[v + c]) / 3); }
  // (each piece has a turn of its own, and what an earlier one took is as if it were not there)
  struct Taken { int turn = -1; double h = 0; };
  std::unordered_map<int64_t, Taken> taken;
  int turn = 0;
  const auto lies = [&](int t) {
    const int d = dir[t] >> 1;
    const double a = mid[t * 3 + (d == 0 ? 2 : 0)], b = mid[t * 3 + (d == 1 ? 2 : 1)], h = mid[t * 3 + d], x = floor(a * side), y = floor(b * side);
    const int64_t key = static_cast<int64_t>((x + 4096) * 8192 + y + 4096);
    for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
      const auto was = taken.find(key + i * 8192 + j);
      if (was != taken.end() && was->second.turn == turn && abs(was->second.h - h) * side > (i || j ? 4.5 : 2.6)) return false;
    }
    Taken& own = taken[key];
    if (own.turn != turn) own = {turn, h};
    return true;
  };
  List<int> piece(nt), stack, sizes;
  const auto flood = [&] {
    std::fill(piece.begin(), piece.end(), -1);
    sizes.clear();
    for (int s = 0; s < nt; s++) {
      if (piece[s] >= 0) continue;
      const int id = static_cast<int>(sizes.size());
      int n = 0;
      turn++;
      lies(s);
      stack.push_back(s);
      piece[s] = id;
      while (!stack.empty()) {
        const int t = stack.back();
        stack.pop_back();
        n++;
        for (int k = 0; k < 3; k++) { const int o = beside[t * 3 + k]; if (o >= 0 && piece[o] < 0 && dir[o] == dir[t] && lies(o)) piece[o] = id, stack.push_back(o); }
      }
      sizes.push_back(n);
    }
  };
  flood();
  // (a scrap goes over to what lies round it, where that sees it at all)
  for (int pass = 0; pass < 4; pass++) {
    int moved = 0;
    for (int t = 0; t < nt; t++) {
      if (sizes[piece[t]] > 24) continue;
      for (int k = 0; k < 3; k++) {
        const int o = beside[t * 3 + k];
        if (o < 0 || dir[o] == dir[t] || sizes[piece[o]] <= sizes[piece[t]]) continue;
        const int v = m.idx[t * 3] * 3, d = dir[o];
        if ((d & 1 ? -N[v + (d >> 1)] : N[v + (d >> 1)]) < 0.25) continue;
        dir[t] = static_cast<uint8_t>(d);
        moved++;
        break;
      }
    }
    if (!moved) break;
    flood();
  }
  const int np = static_cast<int>(sizes.size());
  List<V4> box(np, {INF, INF, -INF, -INF});
  Doubles more(np);
  const auto U = [&](int t, int v) -> V2 { const int o = v * 3, d = dir[t] >> 1; return d == 0 ? V2{P[o + 2], P[o + 1]} : d == 1 ? V2{P[o], P[o + 2]} : V2{P[o], P[o + 1]}; };
  for (int t = 0; t < nt; t++) {
    V4& b = box[piece[t]];
    double f = 0;
    for (int k = 0; k < 3; k++) {
      const int v = m.idx[t * 3 + k];
      const auto [x, y] = U(t, v);
      b = {min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)};
      f += (fine ? fine(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]) : 1) / 3;
    }
    more[piece[t]] += f / sizes[piece[t]];
  }
  // packed on shelves, the tallest first, as big as the square takes them
  const double S = size, GAP = max(2, round(S / 256));
  List<int> order(np);
  std::iota(order.begin(), order.end(), 0);
  List<V2> at(np);
  const auto fits = [&](double scale) {
    const auto h = [&](int i) { return (box[i][3] - box[i][1]) * more[i] * scale + 2 * GAP; };
    const auto w = [&](int i) { return (box[i][2] - box[i][0]) * more[i] * scale + 2 * GAP; };
    std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return h(b) < h(a); });
    double x = 0, y = 0, tall = 0;
    for (const int i : order) {
      if (w(i) > S) return false;
      if (x + w(i) > S) x = 0, y += tall, tall = 0;
      tall = max(tall, h(i));
      if (y + tall > S) return false;
      at[i] = {x + GAP, y + GAP};
      x += w(i);
    }
    return true;
  };
  double a = 1, b = S * 40;
  for (int i = 0; i < 24; i++) { const double c = sqrt(a * b); if (fits(c)) a = c; else b = c; }
  if (!fits(a)) throw Refused("the coat does not fit its texture");
  Atlas out;
  out.size = size;
  std::unordered_map<uint64_t, uint32_t> made;
  made.reserve(nv * 2);
  for (int t = 0; t < nt; t++) for (int k = 0; k < 3; k++) {
    const int v = m.idx[t * 3 + k], p = piece[t];
    const auto [e, first] = made.try_emplace(uint64_t(p) * nv + v, static_cast<uint32_t>(out.of.size()));
    if (first) {
      const auto [x, y] = U(t, v);
      out.of.push_back(v);
      out.uv.push_back(float((at[p][0] + (x - box[p][0]) * more[p] * a) / S));
      out.uv.push_back(float((at[p][1] + (y - box[p][1]) * more[p] * a) / S));
    }
    out.idx.push_back(e->second);
  }
  for (const uint32_t v : out.of) {
    for (int c = 0; c < 3; c++) out.pos.push_back(P[v * 3 + c]), out.nor.push_back(N[v * 3 + c]);
    for (int c = 0; c < 4; c++) out.si.push_back(m.si[v * 4 + c]), out.sw.push_back(m.sw[v * 4 + c]);
  }
  return out;
}

std::vector<uint8_t> paintCoat(const Flesh& flesh, const FleshMesh& m, const Atlas& a, const Paint& paint) {
  const int side = a.size;
  const double S = side;
  std::vector<uint8_t> data(size_t(side) * side * 4), full(size_t(side) * side);
  Spot p;
  Vec3 n;
  for (size_t t = 0; t < a.idx.size(); t += 3) {
    const int i = a.idx[t], j = a.idx[t + 1], k = a.idx[t + 2];
    const double x0 = a.uv[i * 2] * S, y0 = a.uv[i * 2 + 1] * S, x1 = a.uv[j * 2] * S, y1 = a.uv[j * 2 + 1] * S, x2 = a.uv[k * 2] * S, y2 = a.uv[k * 2 + 1] * S;
    const double det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (abs(det) < 1e-9) continue;
    const int u0 = static_cast<int>(max(0, floor(min(x0, x1, x2) - 0.5))), u1 = static_cast<int>(min(S - 1, ceil(max(x0, x1, x2) + 0.5))), v0 = static_cast<int>(max(0, floor(min(y0, y1, y2) - 0.5))), v1 = static_cast<int>(min(S - 1, ceil(max(y0, y1, y2) + 0.5)));
    const int of = a.of[i], form = m.form[of];
    const bool near = m.dug[of] || m.dug[a.of[j]] || m.dug[a.of[k]];
    const auto between = [&](const Floats& f, int e, double w, double b, double c) { return f[i * 3 + e] * w + f[j * 3 + e] * b + f[k * 3 + e] * c; };
    for (int v = v0; v <= v1; v++)
      for (int u = u0; u <= u1; u++) {
        const double px = u + 0.5 - x0, py = v + 0.5 - y0, b = (px * (y2 - y0) - (x2 - x0) * py) / det, c = ((x1 - x0) * py - px * (y1 - y0)) / det, w = 1 - b - c;
        if (w < -0.001 || b < -0.001 || c < -0.001) continue;
        const int o = v * side + u;
        if (full[o]) continue;
        full[o] = 1;
        p.x = between(a.pos, 0, w, b, c);
        p.y = between(a.pos, 1, w, b, c);
        p.z = between(a.pos, 2, w, b, c);
        n.set(between(a.nor, 0, w, b, c), between(a.nor, 1, w, b, c), between(a.nor, 2, w, b, c)).normalize();
        p.nx = n.x; p.ny = n.y; p.nz = n.z;
        flesh.place(form, p.x, p.y, p.z, p);
        p.cut = near ? flesh.cutAt(p.x, p.y, p.z) : std::string_view();
        p.on = {};
        paint(p);
        for (int e = 0; e < 3; e++) data[o * 4 + e] = static_cast<uint8_t>(toInt(clamp(p.c[e], 0, 1) * 255));
        data[o * 4 + 3] = 255;
      }
  }
  // the colour runs out over the edges of the pieces, or the lines between them show
  const int all = side * side;
  V3 sum{};
  int cnt = 0;
  for (int o = 0; o < all; o += 7) if (full[o]) { for (int e = 0; e < 3; e++) sum[e] += data[o * 4 + e]; cnt++; }
  for (double& v : sum) v /= cnt ? cnt : 1;
  List<int> front, next;
  for (int o = 0; o < all; o++) if (full[o]) front.push_back(o);
  for (int pass = 0; pass < max(3, S / 200); pass++) {
    next.clear();
    for (const int o : front) {
      const int x = o % side, y = o / side;
      constexpr int ways[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};
      for (const auto& [dx, dy] : ways) {
        const int u = x + dx, v = y + dy, q = v * side + u;
        if (u < 0 || v < 0 || u >= side || v >= side || full[q]) continue;
        full[q] = 1;
        for (int e = 0; e < 4; e++) data[q * 4 + e] = data[o * 4 + e];
        next.push_back(q);
      }
    }
    front.swap(next);
  }
  for (int o = 0; o < all; o++) if (!full[o]) { for (int e = 0; e < 3; e++) data[o * 4 + e] = static_cast<uint8_t>(sum[e]); data[o * 4 + 3] = 255; }
  return data;
}

}  // namespace fx::animals
