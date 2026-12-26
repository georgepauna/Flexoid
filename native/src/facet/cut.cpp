#include "cut.h"

namespace fx::facet {
namespace {

/** How many planes a corner's error is kept as: a symmetrical 4 by 4, and the surface it was summed over. */
constexpr int Q = 11;
/** Past so many times the length wanted no edge is made. */
constexpr double LONGEST = 1.7;
/** How much of the weight of one end of an edge may hang elsewhere than the other's: 2 is all of it. Cloth that hangs lies in layers,
 *  and those part where a side of one goes straight from one leg to the other and a side of the next does not. */
constexpr double SPREAD = 0.8, HANGS = 0.55;
/** A triangle turns by no more than this while its corner is moved (a cosine). */
constexpr double TURN = 0.25;
/** How far a corner may leave the planes it lies in while it is put in the middle of its neighbours: a share of the length wanted. */
constexpr double EVEN = 0.05;
/** In a fold a length along it counts for so little of itself (the square of it, taken from 1): 2.2 times as long is as good as even. */
constexpr double STRETCH = 0.79;
/** Corners nearer each other than such a share of the length wanted are as good as one. */
constexpr double CRUMB = 0.12;
/** A triangle goes at least so far with the smooth surface it stands for (a cosine); of a figure further off, by so much less. */
constexpr double FACES = 0.3;

/** The corners of a mesh while it is cut, and what is kept of each. */
struct Work {
  Floats pos;
  const Floats &size, &give, &slim, &sw, &runs;
  const List<uint16_t>& si;
  const List<uint8_t>&pin, &hangs;
  Floats N;
  List<int> T, R;
  List<uint8_t> dead;
  List<List<int>> of;
  Doubles err;
  V3 n{};
  double further = 1;
  List<int> near, other;

  double P(int v, int k) const { return pos[size_t(v) * 3 + k]; }
  bool on(int t, int v) const { return T[t * 3] == v || T[t * 3 + 1] == v || T[t * 3 + 2] == v; }

  /** The unit normal of a triangle into `n`; gives back twice its area. */
  double facing(int a, int b, int c) {
    const double ax = P(a, 0), ay = P(a, 1), az = P(a, 2);
    const double ux = P(b, 0) - ax, uy = P(b, 1) - ay, uz = P(b, 2) - az, vx = P(c, 0) - ax, vy = P(c, 1) - ay, vz = P(c, 2) - az;
    const double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = sqrt(x * x + y * y + z * z);
    if (l > 1e-14) n = {x / l, y / l, z / l};
    else n = {0, 0, 0};
    return l;
  }
  void plane(int v, double x, double y, double z, double d, double w) {
    double* e = err.data() + size_t(v) * Q;
    e[0] += w * x * x, e[1] += w * x * y, e[2] += w * x * z, e[3] += w * x * d;
    e[4] += w * y * y, e[5] += w * y * z, e[6] += w * y * d;
    e[7] += w * z * z, e[8] += w * z * d;
    e[9] += w * d * d;
  }
  /** Whether an edge is a line that holds: an open edge, one between two regions, or one where more than two triangles meet. */
  bool held(int a, int b) const {
    int count = 0, was = -1;
    bool mixed = false;
    for (const int t : of[a]) {
      if (!on(t, b)) continue;
      count++;
      if (was >= 0 && was != R[t]) mixed = true;
      was = R[t];
    }
    return count != 2 || mixed;
  }
  /** How far the corner `v` is from the planes that `u` stands for, on the mean of their squares. */
  double off(int u, int v) const {
    const double* q = err.data() + size_t(u) * Q;
    const double x = P(v, 0), y = P(v, 1), z = P(v, 2);
    const double e = x * x * q[0] + 2 * x * y * q[1] + 2 * x * z * q[2] + 2 * x * q[3] + y * y * q[4] + 2 * y * z * q[5] + 2 * y * q[6] + z * z * q[7] + 2 * z * q[8] + q[9];
    return e > 0 ? e / either(q[10], 1e-12) : 0;
  }
  double far(int a, int b) const {
    const double x = P(a, 0) - P(b, 0), y = P(a, 1) - P(b, 1), z = P(a, 2) - P(b, 2);
    if (runs.empty()) return sqrt(x * x + y * y + z * z);
    const auto run = [&](int q) { return double(runs[size_t(a) * 3 + q]) + runs[size_t(b) * 3 + q]; };
    const double s = (x * run(0) + y * run(1) + z * run(2)) / 2;
    return sqrt(x * x + y * y + z * z - STRETCH * s * s);
  }
  /** How differently two corners hang on the bones, 0 to 2. */
  double spread(int a, int b) const {
    double d = 1;
    for (int k = 0; k < 4; k++) {
      const double w = sw[size_t(a) * 4 + k];
      const int bone = si[size_t(a) * 4 + k];
      if (w == 0) continue;
      double o = 0;
      for (int j = 0; j < 4; j++) if (si[size_t(b) * 4 + j] == bone) o += sw[size_t(b) * 4 + j];
      d -= w < o ? w : o;
    }
    return d > 0 ? 2 * d : 0;
  }
  double loose(int v) const { return hangs[v] ? HANGS : SPREAD; }
  /** How well shaped a triangle is: 1 for one of even sides, 0 for a line. */
  double shape(int a, int b, int c) const {
    const double la = far(b, c), lb = far(c, a), lc = far(a, b), s = (la + lb + lc) / 2, area = s * (s - la) * (s - lb) * (s - lc);
    return area > 0 ? (6.928203230275509 * sqrt(area)) / (la * la + lb * lb + lc * lc) : 0;
  }
  /** How far the way that was last found by `facing` goes with the smooth surface at three corners. */
  double along(int a, int b, int c) const {
    const auto M = [&](int v, int k) { return double(N[size_t(v) * 3 + k]); };
    return (n[0] * (M(a, 0) + M(b, 0) + M(c, 0)) + n[1] * (M(a, 1) + M(b, 1) + M(c, 1)) + n[2] * (M(a, 2) + M(b, 2) + M(c, 2))) / 3;
  }
  /** How even the worst triangle round a corner is. */
  double least(int v) const {
    double s = 1;
    for (const int t : of[v]) s = min(s, shape(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]));
    return s;
  }
  /** The corners round a corner. */
  void ring(int u, List<int>& out) const {
    out.clear();
    for (const int t : of[u]) for (int k = 0; k < 3; k++) if (const int v = T[t * 3 + k]; v != u && std::find(out.begin(), out.end(), v) == out.end()) out.push_back(v);
  }

  bool fits(int u, int v) {
    const double s = (double(size[u]) + size[v]) / 2;
    const bool crumb = far(u, v) < CRUMB * s;
    ring(u, near), ring(v, other);
    // the two may share no more corners than the triangles between them have, or the surface folds onto itself
    int shared = 0, between = 0;
    for (const int w : near) if (std::find(other.begin(), other.end(), w) != other.end()) shared++;
    for (const int t : of[u]) if (on(t, v)) between++;
    if (shared != between || (int(near.size() + other.size()) - shared - 2 > 11 && near.size() > 3)) return false;
    // (a thin triangle is only made where there was one as thin)
    double worst = 0.22;
    worst = min(worst, max(double(slim[u]), double(slim[v])));
    for (const int t : of[u]) worst = min(worst, shape(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]));
    for (const int t : of[u]) {
      const int i = T[t * 3] == u ? 0 : T[t * 3 + 1] == u ? 1 : 2, a = T[t * 3 + (i + 1) % 3], b = T[t * 3 + (i + 2) % 3];
      if (a == v || b == v) continue;
      const double la = far(v, a), lb = far(v, b);
      if (la > LONGEST * s || lb > LONGEST * s) return false;
      // (nor is a side drawn out that goes from what moves with one bone to what moves with another: the bend is where it was)
      if ((la > 1.5 * far(u, a) && spread(v, a) > loose(v)) || (lb > 1.5 * far(u, b) && spread(v, b) > loose(v))) return false;
      const double had = facing(u, a, b), x = n[0], y = n[1], z = n[2], went = along(u, a, b);
      // (one that is far too small as it is may turn as it likes: it has to go somewhere. So may a splinter whose corner goes a hair's breadth)
      const bool speck = crumb || (la < 0.3 * s && lb < 0.3 * s && far(a, b) < 0.3 * s);
      if (facing(v, a, b) == 0 || (!speck && had != 0 && n[0] * x + n[1] * y + n[2] * z < TURN)) return false;
      const double goes = along(v, a, b);
      if (goes < FACES - 0.35 * (further - 1) && goes < went) return false;
      if (!speck && shape(v, a, b) < worst) return false;
    }
    return true;
  }
};

/** The next to go is on top: a heap of corners by what their going costs, each with the stamp it had when that was worked out. */
struct Heap {
  struct One { double cost; int who, when; };
  List<One> of;
  static bool before(const One& a, const One& b) { return a.cost < b.cost || (a.cost == b.cost && a.who < b.who); }
  void push(const One& o) {
    size_t i = of.size();
    of.push_back(o);
    while (i > 0) {
      const size_t p = (i - 1) >> 1;
      if (!before(o, of[p])) break;
      of[i] = of[p], i = p;
    }
    of[i] = o;
  }
  void drop() {
    const One o = of.back();
    of.pop_back();
    const size_t n = of.size();
    if (!n) return;
    size_t i = 0;
    for (;;) {
      size_t k = i * 2 + 1;
      if (k >= n) break;
      if (k + 1 < n && before(of[k + 1], of[k])) k++;
      if (before(o, of[k])) break;
      of[i] = of[k], i = k;
    }
    of[i] = o;
  }
};

}  // namespace

double chance(double x, double y, double z, double n) {
  const double s = sin(x * 127.1 + y * 311.7 + z * 74.7 + n * 53.3) * 43758.5453;
  return s - floor(s);
}

Pieces cut(const Cut& m) {
  Work w{.pos = m.pos, .size = m.size, .give = m.give, .slim = m.slim, .sw = m.sw, .runs = m.runs, .si = m.si, .pin = m.pin, .hangs = m.hangs, .N = m.nor};
  Floats& pos = w.pos;
  const int nv = int(pos.size() / 3), parts = m.parts;
  Floats &N = w.N, &size = m.size, &give = m.give;
  List<int>&T = w.T, &R = w.R;
  // corners that lie in one place are one, unless they come apart
  List<int> same(nv);
  std::unordered_map<int64_t, int> first;
  first.reserve(nv);
  const auto cell = [](double x) { return int64_t(min(131071, max(0, floor(x * 2e4 + 65536.5)))); };
  for (int v = 0; v < nv; v++) {
    const int64_t key = ((cell(pos[v * 3]) * 131072 + cell(pos[v * 3 + 1])) * 131072 + cell(pos[v * 3 + 2])) * 4 + m.apart[v];
    const auto [found, fresh] = first.try_emplace(key, v);
    const int at = same[v] = found->second;
    if (fresh) continue;
    for (int k = 0; k < 3; k++) N[at * 3 + k] = float(double(N[at * 3 + k]) + N[v * 3 + k]);
    if (m.pin[v]) m.pin[at] = 1;
    if (m.seen[v]) m.seen[at] = 1;
    if (size[v] < size[at]) size[at] = size[v];
    if (m.slim[v] > m.slim[at]) m.slim[at] = m.slim[v];
    if (give[v] < give[at]) give[at] = give[v];
    for (int k = 0; k < parts; k++) m.sums[at * parts + k] += m.sums[v * parts + k];
  }
  for (int v = 0; v < nv; v++) {
    if (same[v] != v) continue;
    // (where the two faces of a sheet meet there is no such way)
    const double x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = sqrt(x * x + y * y + z * z), k = l > 0.5 ? 1 / l : 0;
    for (int q = 0; q < 3; q++) N[v * 3 + q] = float(N[v * 3 + q] * k);
  }
  for (size_t t = 0; t < m.idx.size(); t += 3) {
    const int a = same[m.idx[t]], b = same[m.idx[t + 1]], c = same[m.idx[t + 2]];
    if (a != b && b != c && a != c) T.insert(T.end(), {a, b, c}), R.push_back(m.region[t / 3]);
  }
  const int nt = int(R.size());
  List<uint8_t>& dead = w.dead;
  dead.assign(nt, 0);
  List<List<int>>& of = w.of;
  of.resize(nv);
  for (int t = 0; t < nt; t++) for (int k = 0; k < 3; k++) of[T[t * 3 + k]].push_back(t);

  w.err.assign(size_t(nv) * Q, 0);
  for (int t = 0; t < nt; t++) {
    const int a = T[t * 3], b = T[t * 3 + 1], c = T[t * 3 + 2];
    const double area = w.facing(a, b, c), nx = w.n[0], ny = w.n[1], nz = w.n[2];
    if (area == 0) continue;
    const double d = -(nx * pos[a * 3] + ny * pos[a * 3 + 1] + nz * pos[a * 3 + 2]);
    for (const int v : {a, b, c}) w.plane(v, nx, ny, nz, d, area), w.err[size_t(v) * Q + 10] += area;
    // a line that holds is held by a plane that stands on it
    for (const auto& [p, q] : {std::pair{a, b}, std::pair{b, c}, std::pair{c, a}}) {
      if (!w.held(p, q)) continue;
      const double ux = double(pos[q * 3]) - pos[p * 3], uy = double(pos[q * 3 + 1]) - pos[p * 3 + 1], uz = double(pos[q * 3 + 2]) - pos[p * 3 + 2], l = either(sqrt(ux * ux + uy * uy + uz * uz), 1);
      const double x = (uy * nz - uz * ny) / l, y = (uz * nx - ux * nz) / l, z = (ux * ny - uy * nx) / l, e = -(x * pos[p * 3] + y * pos[p * 3 + 1] + z * pos[p * 3 + 2]);
      w.plane(p, x, y, z, e, l * l), w.plane(q, x, y, z, e, l * l);
    }
  }

  List<int> stamp(nv), onto(nv, -1), near, other, lines, round;
  Heap heap;
  // Where a corner would best go, and what that costs: of the ways dearer than `past`, those up to that being tried and
  // found not to fit. (Whether one fits is asked when it is its turn: most never have one.)
  const auto weigh = [&](int u, double past = -1) {
    stamp[u]++;
    onto[u] = -1;
    if (m.pin[u] || of[u].empty()) return;
    w.ring(u, near);
    lines.clear();
    for (const int v : near) if (w.held(u, v)) lines.push_back(v);
    // on one line it goes along it; where lines meet or end it stays
    if (!lines.empty() && lines.size() != 2) return;
    double best = 1;
    for (const int v : lines.empty() ? near : lines) {
      const double s = (double(size[u]) + size[v]) / 2, l = w.far(u, v) / s, g = give[u] < give[v] ? give[u] : give[v];
      double p = l * l;
      if (p >= best) continue;
      p += w.off(u, v) / (g * g);
      if (p >= best) continue;
      const double apart = w.spread(u, v) / w.loose(u);
      p += apart * apart;
      if (p >= best || p <= past) continue;
      best = p, onto[u] = v;
    }
    if (onto[u] >= 0) heap.push({best, u, stamp[u]});
  };
  const auto gone = [](List<int>& from, int t) { from.erase(std::find(from.begin(), from.end(), t)); };
  for (size_t step = 0; step <= m.steps.size(); step++) {
    const double times = step ? m.steps[step - 1] : 1;
    if (times != 1) for (int v = 0; v < nv; v++) size[v] = float(size[v] * times), give[v] = float(give[v] * (times * times));
    w.further *= times;
    for (int v = 0; v < nv; v++) if (same[v] == v) weigh(v);
    while (!heap.of.empty()) {
      const auto [p, u, when] = heap.of[0];
      const bool fresh = when == stamp[u];
      const int v = onto[u];
      heap.drop();
      if (!fresh || v < 0) continue;
      if (!w.fits(u, v)) {
        weigh(u, p);
        continue;
      }
      const List<int> had = std::move(of[u]);
      of[u].clear();
      for (const int t : had) {
        if (w.on(t, v)) {
          dead[t] = 1;
          for (int k = 0; k < 3; k++) if (const int c = T[t * 3 + k]; c != u) gone(of[c], t);
          continue;
        }
        for (int k = 0; k < 3; k++) if (T[t * 3 + k] == u) T[t * 3 + k] = v;
        of[v].push_back(t);
      }
      for (int k = 0; k < Q; k++) w.err[size_t(v) * Q + k] += w.err[size_t(u) * Q + k];
      for (int k = 0; k < parts; k++) m.sums[v * parts + k] += m.sums[u * parts + k];
      if (m.seen[u]) m.seen[v] = 1;
      w.ring(v, round);
      weigh(v);
      for (const int c : round) weigh(c);
    }
  }

  const bool evens = !m.even.empty();
  // Two triangles that lie nearly in one plane are parted along whichever way makes the better two.
  for (int pass = 0; pass < (evens ? 5 : 3); pass++) {
    int turned = 0;
    for (int t = 0; t < nt; t++) {
      if (dead[t]) continue;
      for (int k = 0; k < 3; k++) {
        const int a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3], c = T[t * 3 + (k + 2) % 3];
        if (w.held(a, b)) continue;
        const int o = *std::find_if(of[a].begin(), of[a].end(), [&](int x) { return x != t && w.on(x, b); });
        const int d = T[o * 3] != a && T[o * 3] != b ? T[o * 3] : T[o * 3 + 1] != a && T[o * 3 + 1] != b ? T[o * 3 + 1] : T[o * 3 + 2];
        if (d == c) continue;
        w.ring(c, other);
        if (std::find(other.begin(), other.end(), d) != other.end() || of[a].size() < 4 || of[b].size() < 4) continue;
        const double now = min(w.shape(a, b, c), w.shape(b, a, d)), then = min(w.shape(c, d, b), w.shape(d, c, a));
        if (then < now + 0.08) continue;
        w.facing(a, b, c);
        const V3 was = w.n;
        const auto goes = [&] { return w.n[0] * was[0] + w.n[1] * was[1] + w.n[2] * was[2]; };
        w.facing(b, a, d);
        if (goes() < 0.93) continue;
        if (w.facing(d, b, c) == 0 || goes() < 0.8 || w.facing(a, d, c) == 0 || goes() < 0.8) continue;
        // (a, b, c) and (b, a, d) become (a, d, c) and (d, b, c)
        T[t * 3] = a, T[t * 3 + 1] = d, T[t * 3 + 2] = c;
        T[o * 3] = d, T[o * 3 + 1] = b, T[o * 3 + 2] = c;
        gone(of[b], t), gone(of[a], o);
        of[d].push_back(t), of[c].push_back(o);
        turned++;
        break;
      }
    }
    if (!turned && !evens) break;
    if (!evens || pass == 4) continue;
    for (int v = 0; v < nv; v++) {
      if (!m.even[v] || same[v] != v || m.pin[v] || of[v].size() < 3) continue;
      w.ring(v, near);
      if (std::any_of(near.begin(), near.end(), [&](int o) { return w.held(v, o); })) continue;
      float* const at = pos.data() + size_t(v) * 3;
      const std::array<float, 3> was{at[0], at[1], at[2]};
      const double had = w.least(v);
      V3 to{0, 0, 0};
      for (const int o : near) for (int q = 0; q < 3; q++) to[q] += (double(pos[size_t(o) * 3 + q]) - was[q]) / double(near.size());
      const double up = to[0] * N[v * 3] + to[1] * N[v * 3 + 1] + to[2] * N[v * 3 + 2];
      for (int q = 0; q < 3; q++) to[q] -= up * N[v * 3 + q];
      // (along a fold and not over it: no plane it lies in may be left by more than a hair)
      double k = 0.7;
      for (const int t : of[v]) {
        w.facing(T[t * 3], T[t * 3 + 1], T[t * 3 + 2]);
        const double away = abs(w.n[0] * to[0] + w.n[1] * to[1] + w.n[2] * to[2]);
        if (away * k > EVEN * size[v]) k = (EVEN * size[v]) / away;
      }
      for (int q = 0; q < 3; q++) at[q] = float(was[q] + to[q] * k);
      if (w.least(v) <= had) for (int q = 0; q < 3; q++) at[q] = was[q];
    }
  }
  Pieces out;
  for (int t = 0; t < nt; t++) if (!dead[t]) out.tri.insert(out.tri.end(), {T[t * 3], T[t * 3 + 1], T[t * 3 + 2]}), out.region.push_back(R[t]);
  out.pos = std::move(pos);
  return out;
}

}  // namespace fx::facet
