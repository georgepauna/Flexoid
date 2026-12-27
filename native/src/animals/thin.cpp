#include "thin.h"

#include <unordered_map>

namespace fx::animals {

namespace {
/** How much more it counts that an outline goes off its line than that a surface does. */
constexpr double OUTLINE = 6;
/** The square of how far it is from one point to another. */
double far(const Floats& P, int a, int b) { const double x = double(P[a * 3]) - P[b * 3], y = double(P[a * 3 + 1]) - P[b * 3 + 1], z = double(P[a * 3 + 2]) - P[b * 3 + 2]; return x * x + y * y + z * z; }
/** The points of `a` that stay, `per` numbers each. */
template <class T> std::vector<T> take(const std::vector<T>& a, const List<int>& keep, int per) {
  std::vector<T> r(keep.size() * per);
  for (size_t i = 0; i < keep.size(); i++) for (int k = 0; k < per; k++) r[i * per + k] = a[size_t(keep[i]) * per + k];
  return r;
}
struct Spot3 {
  int64_t x, y, z;
  bool operator==(const Spot3&) const = default;
};
struct Spot3Hash { size_t operator()(const Spot3& s) const { return size_t(uint64_t(s.x) * 73856093u ^ uint64_t(s.y) * 19349663u * 31u ^ uint64_t(s.z) * 83492791u * 1021u); } };
}  // namespace

List<int> joined(const Floats& P, const std::vector<uint32_t>& idx) {
  List<int> one(P.size() / 3, -1);
  std::unordered_map<Spot3, int, Spot3Hash> first;
  const auto near = [](double x) { return int64_t(round(x * 1e5)); };
  for (const uint32_t v : idx) {
    if (one[v] >= 0) continue;
    one[v] = first.emplace(Spot3{near(P[v * 3]), near(P[v * 3 + 1]), near(P[v * 3 + 2])}, int(v)).first->second;
  }
  return one;
}

FleshMesh thinSkin(const FleshMesh& m, double triangles) {
  if (m.idx.size() / 3 <= triangles) return m;
  FleshMesh out;
  out.idx = thinSurface({m.pos, m.nor, m.si, m.sw, m.idx, &m.dug}, triangles);
  List<int> to(m.pos.size() / 3, -1), keep;
  for (const uint32_t v : out.idx) if (to[v] < 0) to[v] = -2, keep.push_back(int(v));
  std::sort(keep.begin(), keep.end());
  for (size_t i = 0; i < keep.size(); i++) to[keep[i]] = int(i);
  for (uint32_t& v : out.idx) v = uint32_t(to[v]);
  out.pos = take(m.pos, keep, 3), out.nor = take(m.nor, keep, 3), out.si = take(m.si, keep, 4), out.sw = take(m.sw, keep, 4), out.form = take(m.form, keep, 1), out.dug = take(m.dug, keep, 1);
  out.cuts = m.cuts, out.last = m.last;
  out.from.assign(keep.begin(), keep.end());
  return out;
}

std::vector<uint32_t> thinSurface(const Surface& m, double triangles) {
  const int nv = int(m.pos.size() / 3), nt = int(m.idx.size() / 3);
  const Floats& P = m.pos;
  const Floats* col = m.col;
  List<int> idx(m.idx.begin(), m.idx.end()), own;
  List<uint8_t> gone(nt);
  List<List<int>> twins;
  int left = nt;
  if (col) {
    own = idx;
    twins.resize(nv);
    const List<int> one = joined(P, m.idx);
    for (int& v : idx) {
      List<int>& all = twins[one[v]];
      if (!includes(all, v)) all.push_back(v);
      v = one[v];
    }
    for (int t = 0; t < nt; t++) if (idx[t * 3] == idx[t * 3 + 1] || idx[t * 3 + 1] == idx[t * 3 + 2] || idx[t * 3] == idx[t * 3 + 2]) gone[t] = 1, left--;
  }
  // (as the eye has it: the root of how much light there is)
  Floats seenAs;
  if (col) for (const float c : *col) seenAs.push_back(float(sqrt(max(0.0, double(c)))));
  const auto differ = [&](int a, int b) { return max(abs(double(seenAs[a * 3]) - seenAs[b * 3]), abs(double(seenAs[a * 3 + 1]) - seenAs[b * 3 + 1]), abs(double(seenAs[a * 3 + 2]) - seenAs[b * 3 + 2])); };
  /** Of the points where `v` is, the one most like `a`. */
  const auto like = [&](int a, int v) { int best = v; double least = INF; for (const int o : twins[v]) { const double d = differ(a, o); if (d < least) least = d, best = o; } return best; };
  // the faces round each vertex
  List<List<int>> round(nv);
  for (int t = 0; t < nt; t++) if (!gone[t]) for (int k = 0; k < 3; k++) round[idx[t * 3 + k]].push_back(t);
  // a quadric a vertex: ten numbers, and how much surface is in them
  Doubles Q(size_t(nv) * 11);
  double n[3];
  const auto facing = [&](int a, int b, int c) {
    const double ux = double(P[b * 3]) - P[a * 3], uy = double(P[b * 3 + 1]) - P[a * 3 + 1], uz = double(P[b * 3 + 2]) - P[a * 3 + 2], vx = double(P[c * 3]) - P[a * 3], vy = double(P[c * 3 + 1]) - P[a * 3 + 1], vz = double(P[c * 3 + 2]) - P[a * 3 + 2];
    const double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = either(sqrt(x * x + y * y + z * z), 1e-30);
    n[0] = x / l, n[1] = y / l, n[2] = z / l;
    return l / 2;
  };
  for (int t = 0; t < nt; t++) {
    if (gone[t]) continue;
    const int a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
    const double area = facing(a, b, c), x = n[0], y = n[1], z = n[2], d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]);
    const double q[] = {x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d, 1};
    for (const int v : {a, b, c}) for (int k = 0; k < 11; k++) Q[v * 11 + k] += q[k] * area;
  }
  // (where it ends: a high wall stands on each edge that has one face; and a lower one where two colours meet, so that the line between them stays where it is)
  List<uint8_t> end(nv);
  for (int t = 0; t < nt; t++) if (!gone[t]) for (int k = 0; k < 3; k++) {
    const int a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3];
    double high = OUTLINE;
    bool open = true;
    for (const int o : round[a]) for (int i = 0; i < 3; i++) if (o != t && idx[o * 3 + i] == b) {
      open = false;
      high = col ? differ(own[o * 3 + i], own[t * 3 + (k + 1) % 3]) : 0;
    }
    if (!(high != 0)) continue;
    facing(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]);
    const double ex = double(P[b * 3]) - P[a * 3], ey = double(P[b * 3 + 1]) - P[a * 3 + 1], ez = double(P[b * 3 + 2]) - P[a * 3 + 2], l = either(sqrt(ex * ex + ey * ey + ez * ez), 1e-30);
    const double x = (ey * n[2] - ez * n[1]) / l, y = (ez * n[0] - ex * n[2]) / l, z = (ex * n[1] - ey * n[0]) / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]);
    const double q[] = {x * x, x * y, x * z, x * d, y * y, y * z, y * d, z * z, z * d, d * d, 1};
    for (const int v : {a, b}) { if (open) end[v] = 1; for (int e = 0; e < 11; e++) Q[v * 11 + e] += q[e] * l * l * high; }
  }
  // (a point on a rim is one with something else than itself dug at a neighbour)
  List<uint8_t> rim(nv);
  if (const auto* dug = m.dug) for (int t = 0; t < nt; t++) for (int k = 0; k < 3; k++) { const int a = idx[t * 3 + k], b = idx[t * 3 + (k + 1) % 3]; if ((*dug)[a] != (*dug)[b]) rim[a] = rim[b] = 1; }
  double wide = 0;
  for (int v = 0; v < nv; v++) wide = max(wide, abs(double(P[v * 3 + 1])), abs(double(P[v * 3 + 2])));
  const double LEVER = 0.02 * wide, LONG = 0.0004;
  /** What it costs to have `u` go over to `v`. */
  const auto cost = [&](int u, int v) -> double {
    if ((m.dug && (*m.dug)[u] != (*m.dug)[v]) || (rim[u] && !rim[v]) || (end[u] && !end[v])) return INF;
    const double x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
    const double *a = &Q[size_t(u) * 11], *b = &Q[size_t(v) * 11];
    const auto q = [&](int k) { return a[k] + b[k]; };
    const double off = q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9);
    double other = 0;
    for (int i = 0; i < 4; i++) {
      const double w = m.sw[u * 4 + i], z1 = m.sw[v * 4 + i];
      const int s = m.si[u * 4 + i], s1 = m.si[v * 4 + i];
      double has = 0, had = 0;
      for (int k = 0; k < 4; k++) { if (m.si[v * 4 + k] == s) has += m.sw[v * 4 + k]; if (m.si[u * 4 + k] == s1) had += m.sw[u * 4 + k]; }
      if (w > 0) other += abs(w - has);
      if (z1 > 0 && had == 0) other += z1;
    }
    const double dx = x - P[u * 3], dy = y - P[u * 3 + 1], dz = z - P[u * 3 + 2], hang = other * LEVER;
    double tint = 0;
    if (col) for (const int o : twins[u]) tint = max(tint, m.shade * differ(o, like(o, v)));
    return max(0.0, off) / either(q(10), 1) + hang * hang + tint * tint + LONG * (dx * dx + dy * dy + dz * dz);
  };
  // the edges by what they cost, in a heap; one that has changed since is passed over
  struct Edge { double cost; int u, v; uint32_t stamp; };
  constexpr uint32_t GONE = 0xffffffff;
  List<uint32_t> at(nv);
  List<Edge> edges;
  List<int> heap;
  const auto less = [&](int i, int j) { const Edge &a = edges[i], &b = edges[j]; return a.cost < b.cost || (a.cost == b.cost && (a.u < b.u || (a.u == b.u && a.v < b.v))); };
  const auto up = [&](int i) { const int e = heap[i]; while (i > 0) { const int p = (i - 1) >> 1; if (!less(e, heap[p])) break; heap[i] = heap[p], i = p; } heap[i] = e; };
  const auto down = [&](int i) { const int e = heap[i], N = int(heap.size()); for (;;) { int c = 2 * i + 1; if (c >= N) break; if (c + 1 < N && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], e)) break; heap[i] = heap[c], i = c; } heap[i] = e; };
  const auto offer = [&](int u, int v) { const double c = cost(u, v); if (c == INF) return; edges.push_back({c, u, v, at[u] + at[v]}), heap.push_back(int(edges.size()) - 1), up(int(heap.size()) - 1); };
  List<int> seen(nv, -1);
  const auto near = [&](int v, int mark) { List<int> out; for (const int t : round[v]) for (int k = 0; k < 3; k++) { const int o = idx[t * 3 + k]; if (o != v && seen[o] != mark) seen[o] = mark, out.push_back(o); } return out; };
  int mark = 0;
  for (int v = 0; v < nv; v++) for (const int o : near(v, mark++)) offer(v, o);
  const double flat = m.flat * m.flat;
  // (one that may not go yet may once others have gone: they are tried again for as long as that helps)
  List<int> later;
  int before = left;
  const auto valid = [&](const Edge& e) { return at[e.u] != GONE && at[e.v] != GONE && e.stamp == at[e.u] + at[e.v]; };
  for (;;) {
    if (heap.empty()) {
      if (left <= triangles || left == before) break;
      before = left;
      for (const int e : later) if (valid(edges[e])) heap.push_back(e), up(int(heap.size()) - 1);
      later.clear();
      if (heap.empty()) break;
    }
    if (left <= triangles && edges[heap[0]].cost >= flat) break;
    const int e = heap[0], last = heap.back();
    heap.pop_back();
    if (!heap.empty()) heap[0] = last, down(0);
    if (!valid(edges[e])) continue;
    const int u = edges[e].u, v = edges[e].v;
    // two faces lie along an edge (one, where the surface ends), and their far corners are all that its ends have in common: else a neck closes
    const List<int> mine = near(u, mark++), hers = near(v, mark++);
    int common = 0, along = 0;
    // (`seen` still holds the mark of those next to `v`)
    for (const int o : mine) if (o != v && seen[o] == mark - 1) common++;
    for (const int t : round[u]) if (idx[t * 3] == v || idx[t * 3 + 1] == v || idx[t * 3 + 2] == v) along++;
    if (common != along || along != (end[u] ? 1 : 2) || !includes(hers, u)) { later.push_back(e); continue; }
    // and no face turns over, or comes to be a sliver that was none (which way a sliver faces says nothing: its point does)
    bool bad = false;
    for (const int t : round[u]) {
      const int a = idx[t * 3], b = idx[t * 3 + 1], c = idx[t * 3 + 2];
      if (a == v || b == v || c == v) continue;
      const double was = facing(a, b, c) / max(far(P, a, b), far(P, b, c), far(P, c, a));
      const bool thin = was < 0.01;
      const double x = thin ? m.nor[u * 3] : n[0], y = thin ? m.nor[u * 3 + 1] : n[1], z = thin ? m.nor[u * 3 + 2] : n[2];
      const int A = a == u ? v : a, B = b == u ? v : b, C = c == u ? v : c;
      const double area = facing(A, B, C), l = max(far(P, A, B), far(P, B, C), far(P, C, A));
      if (x * n[0] + y * n[1] + z * n[2] < 0.3 || (area < 0.03 * l && area <= was * l)) { bad = true; break; }
    }
    if (bad) { later.push_back(e); continue; }
    for (const int t : round[u]) {
      const int o = t * 3;
      if (idx[o] == v || idx[o + 1] == v || idx[o + 2] == v) {
        gone[t] = 1, left--;
        for (int k = 0; k < 3; k++) if (idx[o + k] != u) { List<int>& r = round[idx[o + k]]; r.erase(std::find(r.begin(), r.end(), t)); }
      } else {
        for (int k = 0; k < 3; k++) if (idx[o + k] == u) { idx[o + k] = v; if (col) own[o + k] = like(own[o + k], v); }
        round[v].push_back(t);
      }
    }
    round[u].clear();
    for (int k = 0; k < 11; k++) Q[size_t(v) * 11 + k] += Q[size_t(u) * 11 + k];
    at[u] = GONE;
    at[v]++;
    for (const int o : near(v, mark++)) offer(v, o), offer(o, v);
  }
  // what is left, in the order it was in
  const List<int>& names = col ? own : idx;
  std::vector<uint32_t> out;
  for (int t = 0; t < nt; t++) if (!gone[t]) for (int k = 0; k < 3; k++) out.push_back(uint32_t(names[t * 3 + k]));
  return out;
}

}  // namespace fx::animals
