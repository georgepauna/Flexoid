#include "cut.h"

#include "../core/flat.h"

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

/** All that is asked of a corner while its neighbours are weighed, side by side. */
struct Corner {
  double p[3];
  float n[3], run[3], sw[4];
  float size, give, slim;
  uint16_t si[4];
  uint8_t pin, hangs, even;
  /** Its place in the mesh. */
  int who;
};

/** For each corner the triangles on it, in the order they came there: all of them in one list, each with a little room to grow, and moved to its end when that is full. */
struct Round {
  struct Span { int from, many, room; };
  List<int> pool;
  List<Span> at;

  const int* begin(int v) const { return pool.data() + at[v].from; }
  const int* end(int v) const { return pool.data() + at[v].from + at[v].many; }
  int many(int v) const { return at[v].many; }
  void add(int v, int t) {
    Span& s = at[v];
    if (s.many == s.room) {
      const int from = int(pool.size());
      s.room = 2 * s.room + 2;
      pool.resize(pool.size() + s.room);
      std::copy_n(pool.begin() + s.from, s.many, pool.begin() + from);
      s.from = from;
    }
    pool[s.from + s.many++] = t;
  }
  void drop(int v, int t) {
    Span& s = at[v];
    int* const a = pool.data() + s.from;
    int k = 0;
    while (a[k] != t) k++;
    for (s.many--; k < s.many; k++) a[k] = a[k + 1];
  }
  /** Laid out anew for triangles over `n` corners. */
  void lay(const List<int>& T, int n) {
    at.assign(n, {0, 0, 0});
    for (const int v : T) at[v].room++;
    int from = 0;
    for (Span& s : at) s.room += 2, s.from = from, from += s.room;
    pool.resize(from);
    for (size_t i = 0; i < T.size(); i++) { Span& s = at[T[i]]; pool[s.from + s.many++] = int(i / 3); }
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

/** Which corner went into which, one after another; what went before these is in the list they stand behind. */
struct Gone {
  std::shared_ptr<const Gone> before;
  List<int> pairs;
};

}  // namespace

/** What was said of the corners and triangles of a mesh, corners in one place taken together. */
struct Cutter::Said {
  Floats size, give, slim;
  List<uint8_t> pin, out;
};
/** A mesh, or some of its stretches, on the way from fine to big: the corners and triangles that are left, in the order they had. */
struct Cutter::Stage {
  List<Corner> at;
  Doubles err;
  List<int> T, R, id;
  Round round;
  double further = 1;
  std::shared_ptr<const Gone> gone;

  /** The same without what has gone, and without the stretches that are not `mine`. */
  Stage packed(const List<int>& of, const List<uint8_t>& mine) const {
    Stage s;
    s.further = further, s.gone = gone;
    List<int> to(at.size(), -1);
    size_t left = 0, tris = 0;
    for (size_t v = 0; v < at.size(); v++) if (round.many(int(v)) && mine[of[at[v].who]]) left++, tris += round.many(int(v));
    s.at.reserve(left), s.err.reserve(left * Q), s.round.at.reserve(left), s.round.pool.reserve(tris + 2 * left), s.T.reserve(tris), s.R.reserve(tris / 3), s.id.reserve(tris / 3);
    for (size_t v = 0; v < at.size(); v++) if (round.many(int(v)) && mine[of[at[v].who]]) to[v] = int(s.at.size()), s.at.push_back(at[v]), s.err.insert(s.err.end(), err.begin() + v * Q, err.begin() + (v + 1) * Q);
    List<int> is(R.size(), -1);
    // (a triangle that has gone is on none of its corners)
    for (size_t t = 0; t < R.size(); t++) {
      if (R[t] < 0 || to[T[t * 3]] < 0) continue;
      is[t] = int(s.R.size()), s.R.push_back(R[t]), s.id.push_back(id[t]);
      for (int k = 0; k < 3; k++) s.T.push_back(to[T[t * 3 + k]]);
    }
    for (size_t v = 0; v < at.size(); v++) {
      if (to[v] < 0) continue;
      const int from = int(s.round.pool.size()), many = round.many(int(v));
      s.round.at.push_back({from, many, many + 2});
      for (const int* t = round.begin(int(v)); t != round.end(int(v)); t++) s.round.pool.push_back(is[*t]);
      s.round.pool.resize(from + many + 2);
    }
    return s;
  }
};
struct Cutter::Kept {
  /** How many steps past the first it is, and which; the stretches it has, and what was said of them. */
  Doubles steps;
  List<uint8_t> mine;
  std::shared_ptr<const Said> said;
  std::shared_ptr<const Stage> stage;
};

/** A stage while it is cut. */
struct Cutter::Work {
  Stage& s;
  List<Corner>& at;
  Doubles& err;
  List<int>&T, &R;
  Round& round;
  const bool runs;
  V3 n{};
  /** By corner: the stamp of what was last worked out for it, where it would go and at what cost, and a mark for walks round it. */
  List<int> stamp, onto, mark;
  Doubles cost;
  /**
   * By corner, how much of that holds for as long as the triangles on it do: nothing, where a way was left out that had
   * been tried; all of it; or all of it, there being no line that holds at the corner and no other way as good, so that
   * where one corner round it takes the place of another only those two need be looked at.
   */
  enum : uint8_t { NOT, SURE, CLEAR };
  List<uint8_t> sure;
  int tick = 0;
  Heap heap;
  /** A corner beside another: on how many triangles of its, the region of the last, and whether two differ. */
  struct Near { int v, many, region; bool mixed; bool held() const { return many != 2 || mixed; } };
  List<Near> near;
  List<int> list, kinds, thirds;
  Doubles longs;

  explicit Work(Stage& of, bool runs) : s(of), at(of.at), err(of.err), T(of.T), R(of.R), round(of.round), runs(runs), stamp(at.size()), onto(at.size(), -1), mark(at.size()), cost(at.size()), sure(at.size()), near(16) {}

  bool on(int t, int v) const { return T[t * 3] == v || T[t * 3 + 1] == v || T[t * 3 + 2] == v; }

  /** The unit normal of a triangle into `n`; gives back twice its area. */
  double facing(int a, int b, int c) {
    const double *A = at[a].p, *B = at[b].p, *C = at[c].p;
    const double ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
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
    for (const int *t = round.begin(a), *e = round.end(a); t != e; t++) {
      if (!on(*t, b)) continue;
      count++;
      if (was >= 0 && was != R[*t]) mixed = true;
      was = R[*t];
    }
    return count != 2 || mixed;
  }
  /** Every corner round a corner into `near`, with what tells whether the edge to it holds, in one walk; gives back how many there are. */
  int look(int u) {
    int many = 0;
    if (int(near.size()) < 2 * round.many(u)) near.resize(4 * size_t(round.many(u)));
    Near* const to = near.data();
    for (const int *t = round.begin(u), *e = round.end(u); t != e; t++) {
      const int region = R[*t];
      for (const int *c = T.data() + size_t(*t) * 3, *d = c + 3; c != d; c++) {
        if (*c == u) continue;
        int i = 0;
        while (i < many && to[i].v != *c) i++;
        if (i == many) to[many++] = {*c, 1, region, false};
        else if (to[i].many++; to[i].region != region) to[i].mixed = true, to[i].region = region;
      }
    }
    return many;
  }
  /** How far the corner `v` is from the planes that `u` stands for, on the mean of their squares. */
  double off(int u, int v) const {
    const double* q = err.data() + size_t(u) * Q;
    const double x = at[v].p[0], y = at[v].p[1], z = at[v].p[2];
    const double e = x * x * q[0] + 2 * x * y * q[1] + 2 * x * z * q[2] + 2 * x * q[3] + y * y * q[4] + 2 * y * z * q[5] + 2 * y * q[6] + z * z * q[7] + 2 * z * q[8] + q[9];
    return e > 0 ? e / either(q[10], 1e-12) : 0;
  }
  /** The square of how far two corners are apart. */
  double far2(const Corner& a, const Corner& b) const {
    const double x = a.p[0] - b.p[0], y = a.p[1] - b.p[1], z = a.p[2] - b.p[2];
    if (!runs) return x * x + y * y + z * z;
    const auto run = [&](int q) { return double(a.run[q]) + b.run[q]; };
    const double s = (x * run(0) + y * run(1) + z * run(2)) / 2;
    return x * x + y * y + z * z - STRETCH * s * s;
  }
  double far(int a, int b) const { return sqrt(far2(at[a], at[b])); }
  /** How differently two corners hang on the bones, 0 to 2. */
  double spread(int a, int b) const {
    const Corner &A = at[a], &B = at[b];
    double d = 1;
    for (int k = 0; k < 4; k++) {
      const double w = A.sw[k];
      const int bone = A.si[k];
      if (w == 0) continue;
      double o = 0;
      for (int j = 0; j < 4; j++) if (B.si[j] == bone) o += B.sw[j];
      d -= w < o ? w : o;
    }
    return d > 0 ? 2 * d : 0;
  }
  double loose(int v) const { return at[v].hangs ? HANGS : SPREAD; }
  /** How well shaped a triangle of such sides is: 1 for one of even sides, 0 for a line. */
  static double shaped(double la, double lb, double lc) {
    const double s = (la + lb + lc) / 2, area = s * (s - la) * (s - lb) * (s - lc);
    return area > 0 ? (6.928203230275509 * sqrt(area)) / (la * la + lb * lb + lc * lc) : 0;
  }
  double shape(int a, int b, int c) const { return shaped(far(b, c), far(c, a), far(a, b)); }
  /** How far the way that was last found by `facing` goes with the smooth surface at three corners. */
  double along(int a, int b, int c) const {
    const float *A = at[a].n, *B = at[b].n, *C = at[c].n;
    return (n[0] * (double(A[0]) + B[0] + C[0]) + n[1] * (double(A[1]) + B[1] + C[1]) + n[2] * (double(A[2]) + B[2] + C[2])) / 3;
  }
  /** How even the worst triangle round a corner is. */
  double least(int v) const {
    double s = 1;
    for (const int *t = round.begin(v), *e = round.end(v); t != e; t++) s = min(s, shape(T[*t * 3], T[*t * 3 + 1], T[*t * 3 + 2]));
    return s;
  }

  /** What it costs to draw `u` onto `v`; INF where that is more than `most`. */
  double price(int u, int v, double most) const {
    const Corner &a = at[u], &b = at[v];
    const double s = (double(a.size) + b.size) / 2, way = far2(a, b);
    // (too far by more than the last bits of a root and a quotient can be out)
    if (way > most * s * s * (1 + 1e-9)) return INF;
    const double l = sqrt(way) / s, g = a.give < b.give ? a.give : b.give;
    double p = l * l;
    if (p > most) return INF;
    p += off(u, v) / (g * g);
    if (p > most) return INF;
    const double apart = spread(u, v) / loose(u);
    p += apart * apart;
    return p > most ? INF : p;
  }
  /**
   * Where a corner would best go, and what that costs: of the ways dearer than `past`, those up to that being tried and
   * found not to fit. (Whether one fits is asked when it is its turn: most never have one.)
   */
  void weigh(int u, double past = -1) {
    stamp[u]++;
    onto[u] = -1;
    sure[u] = past < 0 ? SURE : NOT;
    if (at[u].pin || !round.many(u)) return;
    const int many = look(u);
    int lines = 0;
    for (int i = 0; i < many; i++) lines += near[i].held();
    // on one line it goes along it; where lines meet or end it stays
    if (lines && lines != 2) return;
    double best = 1;
    bool other = false;
    for (int i = 0; i < many; i++) {
      if (lines && !near[i].held()) continue;
      const double p = price(u, near[i].v, best);
      if (p >= best) { if (p == best) other = true; continue; }
      if (p <= past) continue;
      best = p, onto[u] = near[i].v, other = false;
    }
    cost[u] = best;
    if (past < 0 && !lines && !other) sure[u] = CLEAR;
    if (onto[u] >= 0) heap.push({best, u, stamp[u]});
  }
  /** The same once `v` is where `was` was among those round `u`, which all else about it stays with; `new_`: and was not there before. */
  void weighed(int u, int was, int v, bool new_) {
    if (sure[u] != CLEAR || onto[u] == was) return weigh(u);
    if (!new_) return;
    const double p = price(u, v, cost[u]);
    if (p > cost[u]) return;
    if (p == cost[u]) return weigh(u);
    onto[u] = v, cost[u] = p;
    heap.push({p, u, ++stamp[u]});
  }

  bool fits(int u, int v) {
    const Corner &U = at[u], &V = at[v];
    const double s = (double(U.size) + V.size) / 2;
    const bool crumb = far(u, v) < CRUMB * s;
    // the two may share no more corners than the triangles between them have, or the surface folds onto itself
    int shared = 0, between = 0, mine = 0, others = 0;
    const int his = ++tick, both = ++tick;
    for (const int *t = round.begin(v), *e = round.end(v); t != e; t++) for (int k = 0; k < 3; k++) if (const int c = T[*t * 3 + k]; c != v && mark[c] != his) mark[c] = his, others++;
    for (const int *t = round.begin(u), *e = round.end(u); t != e; t++) {
      if (on(*t, v)) between++;
      for (int k = 0; k < 3; k++) if (const int c = T[*t * 3 + k]; c != u && mark[c] != both) shared += mark[c] == his, mark[c] = both, mine++;
    }
    if (shared != between || (mine + others - shared - 2 > 11 && mine > 3)) return false;
    const int many = round.many(u);
    if (longs.size() < size_t(many) * 2) longs.resize(size_t(many) * 2);
    const int* const mineT = round.begin(u);
    const auto ends = [&](int t) { const int i = T[t * 3] == u ? 0 : T[t * 3 + 1] == u ? 1 : 2; return std::pair{T[t * 3 + (i + 1) % 3], T[t * 3 + (i + 2) % 3]}; };
    for (int i = 0; i < many; i++) {
      const auto [a, b] = ends(mineT[i]);
      if (a == v || b == v) continue;
      const double la = longs[i * 2] = far(v, a), lb = longs[i * 2 + 1] = far(v, b);
      if (la > LONGEST * s || lb > LONGEST * s) return false;
    }
    // (a thin triangle is only made where there was one as thin)
    double worst = -1;
    const auto thin = [&] {
      worst = min(0.22, max(double(U.slim), double(V.slim)));
      for (int i = 0; i < many; i++) worst = min(worst, shape(T[mineT[i] * 3], T[mineT[i] * 3 + 1], T[mineT[i] * 3 + 2]));
      return worst;
    };
    for (int i = 0; i < many; i++) {
      const auto [a, b] = ends(mineT[i]);
      if (a == v || b == v) continue;
      const double la = longs[i * 2], lb = longs[i * 2 + 1];
      // (nor is a side drawn out that goes from what moves with one bone to what moves with another: the bend is where it was)
      if ((la > 1.5 * far(u, a) && spread(v, a) > loose(v)) || (lb > 1.5 * far(u, b) && spread(v, b) > loose(v))) return false;
      const double had = facing(u, a, b), x = n[0], y = n[1], z = n[2], went = along(u, a, b), lc = far(a, b);
      // (one that is far too small as it is may turn as it likes: it has to go somewhere. So may a splinter whose corner goes a hair's breadth)
      const bool speck = crumb || (la < 0.3 * s && lb < 0.3 * s && lc < 0.3 * s);
      if (facing(v, a, b) == 0 || (!speck && had != 0 && n[0] * x + n[1] * y + n[2] * z < TURN)) return false;
      const double goes = along(v, a, b);
      if (goes < FACES - 0.35 * (this->s.further - 1) && goes < went) return false;
      if (!speck && shaped(lc, lb, la) < (worst < 0 ? thin() : worst)) return false;
    }
    return true;
  }

  /** On to triangles so many times bigger. `of`: by corner of the mesh the stretch it is in. */
  void step(double times, const List<int>& of, List<int>& pairs) {
    if (times != 1) for (Corner& c : at) c.size = float(c.size * times), c.give = float(c.give * (times * times));
    s.further *= times;
    // one stretch after another: none knows of the next, and what one takes up is soon at hand
    const int nv = int(at.size());
    List<int> from, order(nv);
    for (const Corner& c : at) { const size_t k = size_t(of[c.who]) + 1; if (k >= from.size()) from.resize(k + 1); from[k]++; }
    for (size_t k = 1; k < from.size(); k++) from[k] += from[k - 1];
    List<int> to = from;
    for (int v = 0; v < nv; v++) order[to[of[at[v].who]]++] = v;
    for (size_t k = 1; k < from.size(); k++) if (from[k] > from[k - 1]) stretch(order.data() + from[k - 1], order.data() + from[k], pairs);
  }
  void stretch(const int* first, const int* last, List<int>& pairs) {
    for (; first != last; first++) weigh(*first);
    while (!heap.of.empty()) {
      const auto [p, u, when] = heap.of[0];
      const bool fresh = when == stamp[u];
      const int v = onto[u];
      heap.drop();
      if (!fresh || v < 0) continue;
      if (!fits(u, v)) {
        weigh(u, p);
        continue;
      }
      list.assign(round.begin(u), round.end(u));
      round.at[u].many = 0;
      const int beside = ++tick, both = ++tick;
      // (two that go may lie on the same three corners: then one beside `u` alone may have been beside `v` all along)
      size_t gone = 0;
      thirds.clear();
      for (const int t : list) {
        const bool dies = on(t, v);
        gone += dies;
        for (int k = 0; k < 3; k++) {
          int& c = T[t * 3 + k];
          if (c != u && mark[c] != both) { mark[c] = dies ? both : beside; if (dies && c != v) thirds.push_back(c); }
          if (dies) { if (c != u) round.drop(c, t); }
          else if (c == u) c = v;
        }
        if (dies) R[t] = -1;
        else round.add(v, t);
      }
      double *E = err.data() + size_t(v) * Q, *F = err.data() + size_t(u) * Q;
      for (int k = 0; k < Q; k++) E[k] += F[k];
      pairs.push_back(at[u].who), pairs.push_back(at[v].who);
      weigh(v);
      // (what was worked out for a corner stands for as long as the triangles on it do)
      list.clear(), kinds.clear();
      const int now = ++tick;
      for (const int *t = round.begin(v), *e = round.end(v); t != e; t++) for (int k = 0; k < 3; k++) if (const int c = T[*t * 3 + k]; c != v && mark[c] != now) list.push_back(c), kinds.push_back(mark[c]), mark[c] = now;
      for (size_t i = 0; i < list.size(); i++) {
        if (kinds[i] == beside || kinds[i] == both) { if (gone == thirds.size()) weighed(list[i], u, v, kinds[i] == beside); else weigh(list[i]); }
        else if (sure[list[i]] == NOT) weigh(list[i]);
      }
      // (one that held to them by a triangle that has gone, and by no other, is looked at when something next to it goes)
      for (const int c : thirds) if (mark[c] != now) sure[c] = NOT;
    }
  }

  /** Two triangles that lie nearly in one plane are parted along whichever way makes the better two; and corners go to the middle of those round them, where that is wanted. */
  void even(bool evens) {
    const int nv = int(at.size()), nt = int(R.size());
    // when a triangle was last looked at, and when last something changed at a corner: what stayed as it was stays as it is
    List<int> seen(nt), changed(nv, 1);
    int when = 1;
    for (int pass = 0; pass < (evens ? 5 : 3); pass++) {
      int turned = 0;
      for (int t = 0; t < nt; t++) {
        if (R[t] < 0 || (changed[T[t * 3]] <= seen[t] && changed[T[t * 3 + 1]] <= seen[t] && changed[T[t * 3 + 2]] <= seen[t])) continue;
        seen[t] = when;
        for (int k = 0; k < 3; k++) {
          const int a = T[t * 3 + k], b = T[t * 3 + (k + 1) % 3], c = T[t * 3 + (k + 2) % 3];
          if (held(a, b)) continue;
          const int o = *std::find_if(round.begin(a), round.end(a), [&](int x) { return x != t && on(x, b); });
          const int d = T[o * 3] != a && T[o * 3] != b ? T[o * 3] : T[o * 3 + 1] != a && T[o * 3 + 1] != b ? T[o * 3 + 1] : T[o * 3 + 2];
          if (d == c || round.many(a) < 4 || round.many(b) < 4 || std::any_of(round.begin(c), round.end(c), [&](int x) { return on(x, d); })) continue;
          const double now = min(shape(a, b, c), shape(b, a, d)), then = min(shape(c, d, b), shape(d, c, a));
          if (then < now + 0.08) continue;
          facing(a, b, c);
          const V3 was = n;
          const auto goes = [&] { return n[0] * was[0] + n[1] * was[1] + n[2] * was[2]; };
          facing(b, a, d);
          if (goes() < 0.93) continue;
          if (facing(d, b, c) == 0 || goes() < 0.8 || facing(a, d, c) == 0 || goes() < 0.8) continue;
          // (a, b, c) and (b, a, d) become (a, d, c) and (d, b, c)
          T[t * 3] = a, T[t * 3 + 1] = d, T[t * 3 + 2] = c;
          T[o * 3] = d, T[o * 3 + 1] = b, T[o * 3 + 2] = c;
          round.drop(b, t), round.drop(a, o);
          round.add(d, t), round.add(c, o);
          when++;
          for (const int v : {a, b, c, d}) changed[v] = when;
          turned++;
          break;
        }
      }
      if (!turned && !evens) break;
      if (!evens || pass == 4) continue;
      for (int v = 0; v < nv; v++) {
        Corner& c = at[v];
        if (!c.even || c.pin || round.many(v) < 3) continue;
        const int many = look(v);
        if (std::any_of(near.begin(), near.begin() + many, [](const Near& o) { return o.held(); })) continue;
        const V3 was{c.p[0], c.p[1], c.p[2]};
        const double had = least(v);
        V3 to{0, 0, 0};
        for (int i = 0; i < many; i++) for (int q = 0; q < 3; q++) to[q] += (at[near[i].v].p[q] - was[q]) / double(many);
        const double up = to[0] * c.n[0] + to[1] * c.n[1] + to[2] * c.n[2];
        for (int q = 0; q < 3; q++) to[q] -= up * c.n[q];
        // (along a fold and not over it: no plane it lies in may be left by more than a hair)
        double k = 0.7;
        for (const int *t = round.begin(v), *e = round.end(v); t != e; t++) {
          facing(T[*t * 3], T[*t * 3 + 1], T[*t * 3 + 2]);
          const double away = abs(n[0] * to[0] + n[1] * to[1] + n[2] * to[2]);
          if (away * k > EVEN * c.size) k = (EVEN * c.size) / away;
        }
        for (int q = 0; q < 3; q++) c.p[q] = float(was[q] + to[q] * k);
        if (least(v) <= had) { for (int q = 0; q < 3; q++) c.p[q] = was[q]; continue; }
        when++, changed[v] = when;
        for (int i = 0; i < many; i++) changed[near[i].v] = when;
      }
    }
  }
};

Cutter::Cutter(const Whole& whole) : m(whole), N(whole.nor), sums(whole.sums) {
  const Floats& pos = m.pos;
  const int nv = int(pos.size() / 3), parts = m.parts;
  // corners that lie in one place are one, unless they come apart
  same.resize(nv);
  Flat<int> first(nv);
  const auto cell = [](double x) { return int64_t(min(131071, max(0, floor(x * 2e4 + 65536.5)))); };
  for (int v = 0; v < nv; v++) {
    const int64_t key = ((cell(pos[v * 3]) * 131072 + cell(pos[v * 3 + 1])) * 131072 + cell(pos[v * 3 + 2])) * 4 + (m.apart.empty() ? 0 : m.apart[v]);
    const auto [found, fresh] = first.put(key, v);
    const int at = same[v] = found;
    if (fresh) continue;
    for (int k = 0; k < 3; k++) N[at * 3 + k] = float(double(N[at * 3 + k]) + N[v * 3 + k]);
    for (int k = 0; k < parts; k++) sums[at * parts + k] += sums[v * parts + k];
  }
  for (int v = 0; v < nv; v++) {
    if (same[v] != v) continue;
    // (where the two faces of a sheet meet there is no such way)
    const double x = N[v * 3], y = N[v * 3 + 1], z = N[v * 3 + 2], l = sqrt(x * x + y * y + z * z), k = l > 0.5 ? 1 / l : 0;
    for (int q = 0; q < 3; q++) N[v * 3 + q] = float(N[v * 3 + q] * k);
  }
  // what hangs together, by its first corner
  List<int> to(nv);
  std::iota(to.begin(), to.end(), 0);
  const auto root = [&](int v) { while (to[v] != v) v = to[v] = to[to[v]]; return v; };
  T.reserve(m.idx.size()), R.reserve(m.idx.size() / 3), id.reserve(m.idx.size() / 3);
  for (size_t t = 0; t < m.idx.size(); t += 3) {
    const int a = same[m.idx[t]], b = same[m.idx[t + 1]], c = same[m.idx[t + 2]];
    if (a == b || b == c || a == c) continue;
    T.insert(T.end(), {a, b, c}), R.push_back(m.region[t / 3]), id.push_back(int(t / 3));
    for (const int v : {b, c}) if (const int x = root(a), y = root(v); x != y) to[std::max(x, y)] = std::min(x, y);
  }
  of.assign(nv, 0);
  for (int v = 0; v < nv; v++) if (same[v] == v) of[v] = to[v] == v ? stretches++ : of[root(v)];
  for (int v = 0; v < nv; v++) of[v] = of[same[v]];
}
Cutter::~Cutter() = default;

/** The mesh as it is before anything is cut, but for the triangles that are not there and the stretches that are not `mine`. */
void Cutter::begin(Stage& s, const Said& said, const List<uint8_t>& mine) const {
  const int nv = int(same.size());
  List<int> to(nv, -1);
  const auto has = [&](size_t t) { return !said.out[id[t]] && mine[of[T[t * 3]]]; };
  size_t many = 0, corners = 0;
  for (size_t t = 0; t < R.size(); t++) if (has(t)) { many++; for (int k = 0; k < 3; k++) corners += std::exchange(to[T[t * 3 + k]], 0) < 0; }
  s.R.reserve(many), s.id.reserve(many), s.T.reserve(many * 3), s.at.reserve(corners);
  for (size_t t = 0; t < R.size(); t++) {
    if (!has(t)) continue;
    const int* const c = T.data() + t * 3;
    s.R.push_back(R[t]), s.id.push_back(id[t]);
    s.T.insert(s.T.end(), c, c + 3);
  }
  for (int v = 0; v < nv; v++) {
    if (to[v] < 0) continue;
    to[v] = int(s.at.size());
    Corner& c = s.at.emplace_back();
    for (int q = 0; q < 3; q++) c.p[q] = m.pos[v * 3 + q], c.n[q] = N[v * 3 + q], c.run[q] = m.runs.empty() ? 0 : m.runs[v * 3 + q];
    for (int q = 0; q < 4; q++) c.sw[q] = m.sw[v * 4 + q], c.si[q] = m.si[v * 4 + q];
    c.size = said.size[v], c.give = said.give[v], c.slim = said.slim[v], c.pin = said.pin[v], c.hangs = m.hangs[v], c.even = !m.even.empty() && m.even[v], c.who = v;
  }
  for (int& v : s.T) v = to[v];
  s.round.lay(s.T, int(s.at.size()));
  s.err.assign(s.at.size() * Q, 0);
  Work w(s, !m.runs.empty());
  for (size_t t = 0; t < s.R.size(); t++) {
    const int a = s.T[t * 3], b = s.T[t * 3 + 1], c = s.T[t * 3 + 2];
    const double area = w.facing(a, b, c), nx = w.n[0], ny = w.n[1], nz = w.n[2];
    if (area == 0) continue;
    const double *A = s.at[a].p, d = -(nx * A[0] + ny * A[1] + nz * A[2]);
    for (const int v : {a, b, c}) w.plane(v, nx, ny, nz, d, area), s.err[size_t(v) * Q + 10] += area;
    // a line that holds is held by a plane that stands on it
    for (const auto& [p, q] : {std::pair{a, b}, std::pair{b, c}, std::pair{c, a}}) {
      if (!w.held(p, q)) continue;
      const double *P = s.at[p].p, *O = s.at[q].p, ux = O[0] - P[0], uy = O[1] - P[1], uz = O[2] - P[2], l = either(sqrt(ux * ux + uy * uy + uz * uz), 1);
      const double x = (uy * nz - uz * ny) / l, y = (uz * nx - ux * nz) / l, z = (ux * ny - uy * nx) / l, e = -(x * P[0] + y * P[1] + z * P[2]);
      w.plane(p, x, y, z, e, l * l), w.plane(q, x, y, z, e, l * l);
    }
  }
}

Pieces Cutter::to(const Wanted& how) {
  const int nv = int(same.size());
  const auto said = std::make_shared<Said>(Said{how.size, how.give, how.slim, how.pin, how.out});
  Pieces out;
  out.pos = m.pos, out.sums = sums, out.seen = how.seen;
  for (int v = 0; v < nv; v++) {
    const int at = same[v];
    if (at == v) continue;
    if (how.pin[v]) said->pin[at] = 1;
    if (how.seen[v]) out.seen[at] = 1;
    said->size[at] = std::min(said->size[at], how.size[v]), said->slim[at] = std::max(said->slim[at], how.slim[v]), said->give[at] = std::min(said->give[at], how.give[v]);
  }
  // what nobody sees any of is not cut
  List<uint8_t> left(stretches);
  for (size_t t = 0; t < R.size(); t++) if (!said->out[id[t]]) for (int k = 0; k < 3; k++) if (how.all || out.seen[T[t * 3 + k]]) left[of[T[t * 3]]] = 1;

  struct Done { int id, region; std::array<int, 3> at; };
  List<Done> done;
  // the stretches that are `mine` from the stage they are at on to the end; every stage on the way is kept
  const auto on = [&](Stage stage, size_t next, const List<uint8_t>& mine) {
    for (size_t k = next; k <= how.steps.size(); k++) {
      const auto pairs = std::make_shared<Gone>();
      pairs->before = std::move(stage.gone);
      Work(stage, !m.runs.empty()).step(k ? how.steps[k - 1] : 1, of, pairs->pairs);
      stage.gone = pairs;
      stage = stage.packed(of, mine);
      kept.push_back({Doubles(how.steps.begin(), how.steps.begin() + k), mine, said, std::make_shared<const Stage>(stage)});
    }
    Work(stage, !m.runs.empty()).even(!m.even.empty());
    for (size_t t = 0; t < stage.R.size(); t++) {
      const auto who = [&](int k) { return stage.at[stage.T[t * 3 + k]].who; };
      done.push_back({stage.id[t], stage.R[t], {who(0), who(1), who(2)}});
    }
    if (!m.even.empty()) for (const Corner& c : stage.at) for (int q = 0; q < 3; q++) out.pos[size_t(c.who) * 3 + q] = float(c.p[q]);
    // what the corners that went leave to those they went into, in the order they went
    List<const Gone*> all;
    for (const Gone* g = stage.gone.get(); g; g = g->before.get()) all.push_back(g);
    for (auto g = all.rbegin(); g != all.rend(); ++g)
      for (size_t i = 0; i < (*g)->pairs.size(); i += 2) {
        const int u = (*g)->pairs[i], v = (*g)->pairs[i + 1];
        if (!mine[of[v]]) continue;
        for (int k = 0; k < m.parts; k++) out.sums[v * m.parts + k] += out.sums[u * m.parts + k];
        if (out.seen[u]) out.seen[v] = 1;
      }
  };
  // from the furthest stage of each that was reached with the same said of it, or from the beginning
  List<size_t> ways;
  for (size_t i = 0; i < kept.size(); i++) if (kept[i].steps.size() <= how.steps.size() && std::equal(kept[i].steps.begin(), kept[i].steps.end(), how.steps.begin())) ways.push_back(i);
  std::stable_sort(ways.begin(), ways.end(), [&](size_t a, size_t b) { return kept[a].steps.size() > kept[b].steps.size(); });
  std::map<const Said*, List<uint8_t>> alike;
  for (const size_t i : ways) {
    // (`kept` grows as this goes on)
    const Kept way = kept[i];
    const auto [is, fresh] = alike.try_emplace(way.said.get(), stretches, uint8_t(1));
    if (fresh) {
      const Said &a = *way.said, &b = *said;
      for (int v = 0; v < nv; v++) if (same[v] == v && (a.size[v] != b.size[v] || a.give[v] != b.give[v] || a.slim[v] != b.slim[v] || a.pin[v] != b.pin[v])) is->second[of[v]] = 0;
      for (size_t t = 0; t < R.size(); t++) if (a.out[id[t]] != b.out[id[t]]) is->second[of[T[t * 3]]] = 0;
    }
    List<uint8_t> mine(stretches);
    bool any = false;
    for (int s = 0; s < stretches; s++) if (left[s] && way.mine[s] && is->second[s]) mine[s] = 1, left[s] = 0, any = true;
    if (any) on(way.stage->packed(of, mine), way.steps.size() + 1, mine);
  }
  if (std::find(left.begin(), left.end(), 1) != left.end()) {
    Stage stage;
    begin(stage, *said, left);
    on(std::move(stage), 0, left);
  }
  std::sort(done.begin(), done.end(), [](const Done& a, const Done& b) { return a.id < b.id; });
  out.tri.reserve(done.size() * 3), out.region.reserve(done.size());
  for (const Done& d : done) out.tri.insert(out.tri.end(), d.at.begin(), d.at.end()), out.region.push_back(d.region);
  return out;
}

}  // namespace fx::facet
