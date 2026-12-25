#include "simplify.h"

#include "../core/bones.h"
#include "../core/math.h"

namespace fx::game {

namespace {

/** A set of line numbers (or pairs of them), small enough to look through. */
struct Few {
  List<int64_t> all;
  bool has(int64_t x) const { return std::find(all.begin(), all.end(), x) != all.end(); }
  void add(int64_t x) { if (!has(x)) all.push_back(x); }
};

struct Grid {
  int m = 0;
  int base = 0;
  int R = 0;
  int C = 0;
  List<int> rows;
  List<int> cols;
  bool flip = false;
  /** Columns whose quads the full build cut along the other diagonal (one half of a face, the other in a mirror), if any. */
  List<uint8_t> turn;
  /** Prefix sums over the quads that are there, (R) × (C), and over those that never were (torn away, cut out). */
  List<int> sum;
  List<int> gone;
  int tris = 0;
  int ver = 0;
  bool closed = false;
  /** Its last row lies on its first: a loop (the ring a strap hangs by, the frame of a buckle, the rim of a lens). */
  bool loop = false;
  double care = 1;
  int sides = 3;
  /** Rows and columns that stay whatever they cost, and pairs of them (first * 65536 + last) that keep a line between them. */
  std::array<Few, 2> fixed;
  std::array<Few, 2> apart;
  /** The grids that lie on this one: a line of theirs that would dive under it is cheaper once this one is thinned there. */
  Few on;
  /** Has something under it or over it that its lines cost by. */
  bool layered = false;
  /** Rows and columns that cost more than their shape for what lies under them, with the cost they were last offered at and what their shape costs: cheaper once that is thinned. In the order they were first put in. */
  struct Held { int id; double err, shape; };
  struct Holding {
    List<Held> all;
    void set(int id, double err, double shape) {
      for (Held& h : all) if (h.id == id) { h.err = err, h.shape = shape; return; }
      all.push_back({id, err, shape});
    }
    void drop(int id) { for (size_t i = 0; i < all.size(); i++) if (all[i].id == id) { all.erase(all.begin() + i); return; } }
  };
  std::array<Holding, 2> held;
};
struct Cand {
  double err;
  /** How far the surface moves, of `err`: the rest is layers. */
  double shape;
  /** How many lines had gone when this was worked out. */
  int when;
  int g;
  /** 0: a row, 1: a column. */
  int axis;
  int id;
  int ver;
};

double sq(double x, double y, double z) { return x * x + y * y + z * z; }
/** An outer layer under the one it lies on shows as a patch of the wrong colour: that is this many times worse than a surface as far out of place. */
constexpr double DIVE = 8;
/** What a link of a thing's chain is dearer than its size says: gone one by one, they leave what hangs by them in the air. */
constexpr double LINK = 5;

bool same(const Floats& p, int a, int b) {
  const double dx = double(p[a]) - p[b], dy = double(p[a + 1]) - p[b + 1], dz = double(p[a + 2]) - p[b + 2];
  return dx * dx + dy * dy + dz * dz < 1e-13;
}
int P(const Grid& g, int r, int c) { return (g.base + r * g.C + c) * 3; }
int count(const List<int>& s, int C, int r0, int r1, int c0, int c1) { return s[r1 * C + c1] - s[r0 * C + c1] - s[r1 * C + c0] + s[r0 * C + c0]; }

/** The place of `x` among the lines left: the last of them not after it, short of the last. */
int seat(const List<int>& line, double x) {
  int lo = 0, hi = static_cast<int>(line.size()) - 2;
  while (lo < hi) {
    const int mid = (lo + hi + 1) >> 1;
    if (line[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Something of a list of triangles that hangs together: which triangles, and half of how big it is. */
struct Loose {
  int m = 0;
  List<int> tris;
  V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
  double half() const { return hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; }
};
/** What of a list of triangles hangs together, by where its corners are (a box has each of them three times). */
List<Loose> pieces(int m, const Floats& pos, const List<uint32_t>& ix) {
  std::map<std::array<float, 3>, int> at;
  List<int> top, corner;
  const auto find = [&](int i) { while (top[i] != i) i = top[i] = top[top[i]]; return i; };
  for (uint32_t v : ix) {
    const auto [k, fresh] = at.try_emplace({pos[v * 3] + 0.0f, pos[v * 3 + 1] + 0.0f, pos[v * 3 + 2] + 0.0f}, int(top.size()));
    if (fresh) top.push_back(k->second);
    corner.push_back(k->second);
  }
  for (size_t t = 0; t < ix.size(); t += 3) for (int k : {1, 2}) if (const int a = find(corner[t]), b = find(corner[t + k]); a != b) top[max(a, b)] = min(a, b);
  List<Loose> out;
  List<int> which(top.size(), -1);
  for (size_t i = 0; i < ix.size(); i++) {
    int& w = which[find(corner[i])];
    if (w < 0) w = int(out.size()), out.emplace_back().m = m;
    if (i % 3 == 0) out[w].tris.push_back(int(i / 3));
    for (int k = 0; k < 3; k++) { const double x = pos[ix[i] * 3 + k]; out[w].lo[k] = min(out[w].lo[k], x), out[w].hi[k] = max(out[w].hi[k], x); }
  }
  return out;
}

struct Thinning {
  const List<const ThinMesh*>& meshes;
  const double lever, shade, room;
  const bool bits;
  List<Grid> grids;
  List<List<int>> under, over;
  // of the line last costed: whether it would be cheaper with what is under it thinned, and how far the surface moves
  bool held = false;
  double shape = 0, low = 0;
  const double slack, through;
  std::array<float, BONE_COUNT> acc{};

  Thinning(const List<const ThinMesh*>& meshes, double lever, double shade, double room, bool bits) : meshes(meshes), lever(lever), shade(shade), room(room), bits(bits), slack(3 * room), through(60 * room) {}

  /** Walk the quads left in a grid, those between some of its lines; `emit` gets the corners of each triangle. */
  template <class Emit> int walk(const Grid& g, Emit&& emit, int i0, int i1, int j0, int j1) const {
    const Floats& p = *meshes[g.m]->pos;
    const List<int>& s = g.sum;
    const int C = g.C;
    int n = 0;
    for (int i = i0; i < i1; i++) {
      const int r0 = g.rows[i], r1 = g.rows[i + 1];
      for (int j = j0; j < j1; j++) {
        const int c0 = g.cols[j], c1 = g.cols[j + 1];
        // a block is drawn if any of it shows: what is seen is never left out
        if (!count(s, C, r0, r1, c0, c1)) continue;
        const int a = P(g, r0, c0), b = P(g, r0, c1), c = P(g, r1, c0), d = P(g, r1, c1);
        // (cut along the diagonal the full build cut it by)
        const bool turned = !g.turn.empty() && g.turn[c0];
        const int e = turned ? d : c, f = turned ? a : b;
        if (!same(p, a, b) && !same(p, b, e) && !same(p, a, e)) {
          n++;
          if (g.flip) emit(a / 3, e / 3, b / 3);
          else emit(a / 3, b / 3, e / 3);
        }
        if (!same(p, f, d) && !same(p, d, c) && !same(p, f, c)) {
          n++;
          if (g.flip) emit(f / 3, c / 3, d / 3);
          else emit(f / 3, d / 3, c / 3);
        }
      }
    }
    return n;
  }
  template <class Emit> int walk(const Grid& g, Emit&& emit) const { return walk(g, emit, 0, static_cast<int>(g.rows.size()) - 1, 0, static_cast<int>(g.cols.size()) - 1); }

  /** The point of the block between rows r0, r1 and columns c0, c1, drawn as its two triangles, that stands for row `r` and column `c` of the grid as it was made. */
  void spot(const Grid& g, int r0, int r1, int c0, int c1, double r, double c, V3& out) const {
    const double fr = (r - r0) / (r1 - r0), fc = (c - c0) / (c1 - c0);
    const Floats& p = *meshes[g.m]->pos;
    const int a = P(g, r0, c0), b = P(g, r0, c1), e = P(g, r1, c0), d = P(g, r1, c1);
    if (fr + fc <= 1) for (int k = 0; k < 3; k++) out[k] = p[a + k] + fc * (double(p[b + k]) - p[a + k]) + fr * (double(p[e + k]) - p[a + k]);
    else for (int k = 0; k < 3; k++) out[k] = p[d + k] + (1 - fc) * (double(p[e + k]) - p[d + k]) + (1 - fr) * (double(p[b + k]) - p[d + k]);
  }
  /** Where a grid's surface is now at a row and column of the grid it was made as, into `at`: false where it draws nothing. */
  bool where(const Grid& g, double row, double col, V3& at) const {
    if (!g.tris) return false;
    const int i = seat(g.rows, row), j = seat(g.cols, col);
    const int r0 = g.rows[i], r1 = g.rows[i + 1], c0 = g.cols[j], c1 = g.cols[j + 1];
    if (!count(g.sum, g.C, r0, r1, c0, c1)) return false;
    spot(g, r0, r1, c0, c1, row, col, at);
    return true;
  }
  /**
   * Whether anything is drawn beside line `across[i]` between the lines `l0` and `l1` that cross it; with
   * `half`, only in the block after it.
   */
  bool shown(const Grid& g, int axis, int l0, int l1, const List<int>& across, int i, int half) const {
    const int n = static_cast<int>(across.size()) - 1;
    const bool ring = g.closed && !axis;
    for (int s = half; s < 2; s++) {
      int j = i - 1 + s;
      if (j < 0 || j >= n) {
        if (!ring) continue;
        j = j < 0 ? n - 1 : 0;
      }
      if (axis ? count(g.sum, g.C, across[j], across[j + 1], l0, l1) : count(g.sum, g.C, l0, l1, across[j], across[j + 1])) return true;
    }
    return false;
  }
  /**
   * What a layer costs that is `v` short of its room over the one under it: as far as that up to what lifting it
   * clear mends unseen, and steeply from there. Once it is through it is through: deeper costs no more than a
   * surface as far out of place again. Else, at a budget that layers in order cannot meet, what hangs free of
   * everything pays for them all (a coat's skirt down to three rows, and the seat under it through that).
   */
  double price(double v) const { return v <= 0 ? 0 : v <= slack ? v : min(slack + (v - slack) * DIVE, through + v); }
  /**
   * What it costs two layers when the surface at vertex q moves from `was` to `is`: how much further the
   * upper one dives under the lower than before, where both are drawn. `end`: q is on a line that stays, and
   * has not moved; `after` and `drawn`: whether the surface is drawn there once the line is out, and whether
   * it was. What was out of sight under something and no longer is counts in full.
   */
  double dive(const Grid& g, int q, bool end, bool after, bool drawn, const V3& is, const V3& was) {
    const ThinMesh& mesh = *meshes[g.m];
    const Floats& n = *mesh.nor;
    double worst = 0;
    V3 p;
    for (int side = 0; side < 2; side++) {
      // side 0: this is the upper layer, and what is under it may come through; side 1: this is the lower one, where it is drawn
      const List<int>& to = (side ? over : under)[g.m];
      if (to.empty() || (side ? !after || (end && drawn) : end)) continue;
      const Lie& lie = side ? *mesh.over : *mesh.under;
      const double up = side ? -1 : 1;
      for (int k = q * lie.per, e = k + lie.per; k < e && to[k] >= 0; k++) {
        if (!where(grids[to[k]], lie.row[k], lie.col[k], p)) continue;
        const double lim = min(double(lie.gap[k]), room);
        const double now = price(lim - up * ((is[0] - p[0]) * n[q * 3] + (is[1] - p[1]) * n[q * 3 + 1] + (is[2] - p[2]) * n[q * 3 + 2]));
        if (now <= 0) continue;
        const double before = side && !drawn ? 0 : price(lim - up * ((was[0] - p[0]) * n[q * 3] + (was[1] - p[1]) * n[q * 3 + 1] + (was[2] - p[2]) * n[q * 3 + 2]));
        if (now - before > worst) worst = now - before;
        if (!side && now - before > low) low = now - before;
      }
    }
    return worst;
  }

  /** How far vertex q is from the run a → b, and how far its weights are from the blend. */
  double off(const ThinMesh& mesh, int q, int a, int b) {
    const Floats& p = *mesh.pos;
    const double ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
    const double ux = p[b * 3] - ax, uy = p[b * 3 + 1] - ay, uz = p[b * 3 + 2] - az;
    const double wx = p[q * 3] - ax, wy = p[q * 3 + 1] - ay, wz = p[q * 3 + 2] - az;
    const double uu = ux * ux + uy * uy + uz * uz;
    double t = uu > 1e-14 ? (wx * ux + wy * uy + wz * uz) / uu : 0.5;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    // (squared, till the furthest off is known)
    double far = sq(wx - ux * t, wy - uy * t, wz - uz * t);
    const List<uint16_t>& si = *mesh.si;
    const Floats& sw = *mesh.sw;
    for (int k = 0; k < 4; k++) {
      float& to = acc[si[q * 4 + k]];
      to = float(double(to) + sw[q * 4 + k]);
      float& less = acc[si[a * 4 + k]];
      less = float(less - (1 - t) * sw[a * 4 + k]);
      float& also = acc[si[b * 4 + k]];
      also = float(also - t * sw[b * 4 + k]);
    }
    double w = 0;
    for (int i = 0; i < 12; i++) {
      float& of = acc[si[(i % 3 == 0 ? q : i % 3 == 1 ? a : b) * 4 + i / 3]];
      w += abs(double(of));
      of = 0;
    }
    const double s0 = 1 - t;
    const int q3 = q * 3, a3 = a * 3, b3 = b * 3;
    const auto bend = [&](const Floats& s) { return sq(s[q3] - s0 * s[a3] - t * s[b3], s[q3 + 1] - s0 * s[a3 + 1] - t * s[b3 + 1], s[q3 + 2] - s0 * s[a3 + 2] - t * s[b3 + 2]); };
    for (const Floats& s : mesh.poses) far = max(far, bend(s));
    double e = max(sqrt(far), 0.5 * w * lever);
    if (mesh.paint && uu > 1e-14) {
      const Floats& uv = *mesh.paint->uv;
      const std::vector<uint8_t>& data = *mesh.paint->data;
      const int size = mesh.paint->size;
      const double au = uv[a * 2], av = uv[a * 2 + 1], du = uv[b * 2] - au, dv = uv[b * 2 + 1] - av, qu = uv[q * 2], qv = uv[q * 2 + 1];
      const double dd = du * du + dv * dv;
      const double slide = dd > 1e-12 ? hyp(qu - au - t * du, qv - av - t * dv) * sqrt(uu / dd) : 0;
      if (slide > e * 0.25) {
        // how much the picture changes on the way from one neighbour over this point to the other
        double lo = 255, hi = 0;
        for (int k = 0; k <= 12; k++) {
          const double f = k / 6.0, x = f < 1 ? au + (qu - au) * f : qu + (au + du - qu) * (f - 1), y = f < 1 ? av + (qv - av) * f : qv + (av + dv - qv) * (f - 1);
          const int o = (min(size - 1, max(0, toInt(y * size))) * size + min(size - 1, max(0, toInt(x * size)))) * 4;
          const double l = 0.3 * data[o] + 0.6 * data[o + 1] + 0.1 * data[o + 2];
          if (l < lo) lo = l;
          if (l > hi) hi = l;
        }
        e = max(e, slide * min(1.0, (hi - lo) / 64));
      }
    }
    if (!mesh.moves.empty()) {
      far = 0;
      for (const Floats* m : mesh.moves) far = max(far, bend(*m));
      e = max(e, sqrt(far));
    }
    if (shade != 0 && mesh.col) {
      const Floats& col = *mesh.col;
      for (int k = 0; k < 3; k++) e = max(e, shade * abs(col[q * 3 + k] - (1 - t) * col[a * 3 + k] - t * col[b * 3 + k]));
    }
    return e;
  }

  /** Cost of taking out row or column `id`: the worst any point between its neighbours ends up off. */
  double cost(const Grid& g, int axis, int id) {
    const ThinMesh& mesh = *meshes[g.m];
    const List<int>&line = axis ? g.cols : g.rows, &across = axis ? g.rows : g.cols;
    const int n = static_cast<int>(line.size()), wide = static_cast<int>(across.size());
    const int k = static_cast<int>(std::find(line.begin(), line.end(), id) - line.begin());
    if (k <= 0 || k >= n - 1) return INF;
    // a ring keeps three sides, a strip two lines
    if (n <= (axis && g.closed ? g.sides + 1 : 2)) return INF;
    // a loop keeps three sides too, or goes whole: with two it is one bar, there and back (a ring closed up, a rim folded flat)
    const bool whole = !axis && g.loop && n == 4;
    const int lo = whole ? line[0] : line[k - 1], hi = whole ? line[3] : line[k + 1];
    if (g.fixed[axis].has(id) || g.apart[axis].has(int64_t(lo) * 65536 + hi) || (whole && (g.fixed[0].has(line[1]) || g.fixed[0].has(line[2])))) return INF;
    const Floats& p = *mesh.pos;
    // the last row between two ends that are points: without it there is nothing left to draw
    double worst = 0;
    if ((mesh.whole || bits) && !axis && n == 3) {
      bool points = true;
      for (int r : {lo, hi}) for (int c : g.cols) if (points && !same(p, P(g, r, g.cols[0]), P(g, r, c))) points = false;
      if (points && mesh.whole) return INF;
      // (of a thing: a rod that goes is missed by its length, not by how thick it was)
      if (points) { const int a = P(g, lo, 0), b = P(g, hi, 0); worst = sqrt(sq(double(p[b]) - p[a], double(p[b + 1]) - p[a + 1], double(p[b + 2]) - p[a + 2])) / 2; }
    }
    // a block that would join cloth to a hole or to a torn edge closes it: that costs the size of what is closed
    for (int i = 0; i + 1 < wide; i++) {
      const int x0 = across[i], x1 = across[i + 1];
      const int r0 = axis ? x0 : lo, r1 = axis ? x1 : hi, c0 = axis ? lo : x0, c1 = axis ? hi : x1;
      const int gone = count(g.gone, g.C, r0, r1, c0, c1);
      if (!gone || !count(g.sum, g.C, r0, r1, c0, c1)) continue;
      const int a = P(g, r0, c0), b = P(g, r0, c1), c = P(g, r1, c0);
      const auto run = [&](int b) { return hyp(double(p[b]) - p[a], double(p[b + 1]) - p[a + 1], double(p[b + 2]) - p[a + 2]); };
      const double area = run(b) * run(c);
      const double e = sqrt((area * gone) / ((r1 - r0) * (c1 - c0)));
      if (e > worst) worst = e;
    }
    const List<int>*dn = g.layered && !under[g.m].empty() ? &under[g.m] : nullptr, *up = g.layered && !over[g.m].empty() ? &over[g.m] : nullptr;
    const int per = mesh.under ? mesh.under->per : mesh.over ? mesh.over->per : 1;
    const bool ring = axis && g.closed;
    double deep = 0;
    low = 0;
    V3 is, was;
    for (int i = 0; i < wide; i++) {
      const int x = across[i];
      const auto at = [&](int q) { return axis ? g.base + x * g.C + q : g.base + q * g.C + x; };
      const int a = at(lo), b = at(hi);
      for (int q = lo + 1; q < hi; q++) {
        const double e = off(mesh, at(q), a, b);
        if (e > worst) worst = e;
      }
      if (!dn && !up) continue;
      // Layers. Looked at along this line, and along the middle of the block after it: a tube of three sides has its top there
      const int p0 = k >= 2 ? k - 2 : ring ? n - 2 : -1, p1 = k + 2 < n ? k + 1 : ring ? 0 : -1;
      for (int half = 0; half < 2; half++) {
        if (half && (i + 1 >= wide || across[i + 1] - x < 2)) break;
        const int y = half ? (x + across[i + 1]) >> 1 : x;
        // the block the line is looked at in: the one after it, or for the last line the one before
        const int j = i + 1 < wide ? i : i - 1, y0 = across[j], y1 = across[j + 1];
        // what is drawn there now, either side of the line that goes, and once it is gone
        const bool after = shown(g, axis, lo, hi, across, i, half), b0 = shown(g, axis, lo, id, across, i, half), b1 = shown(g, axis, id, hi, across, i, half);
        for (int q = lo; q <= hi; q++) {
          const int v = axis ? g.base + y * g.C + q : g.base + q * g.C + y;
          if (!((dn && (*dn)[v * per] >= 0) || (up && (*up)[v * per] >= 0))) continue;
          const bool end = q == lo || q == hi, drawn = q < id ? b0 : q > id ? b1 : b0 || b1;
          if (end) {
            // an end stays where it is: it counts where it was out of sight, under something, and no longer is
            if (!after || !up || drawn) continue;
            const int pj = q == lo ? p0 : p1;
            if (pj >= 0 && shown(g, axis, line[pj], line[pj + 1], across, i, half)) continue;
          }
          const int m0 = q <= id ? lo : id, m1 = q <= id ? id : hi;
          if (axis) spot(g, y0, y1, lo, hi, y, q, is), spot(g, y0, y1, m0, m1, y, q, was);
          else spot(g, lo, hi, y0, y1, q, y, is), spot(g, m0, m1, y0, y1, q, y, was);
          const double e = dive(g, v, end, after, drawn, is, was);
          if (e > deep) deep = e;
        }
      }
    }
    // (and of a thing, a loop that goes whole may be a link of the chain the rest of it hangs by)
    if (whole && bits) worst *= LINK;
    shape = worst * g.care;
    held = low > worst;
    // a layer that comes through is as bad wherever it is: care is for shape
    return max(worst * g.care, deep);
  }
};

/** A binary heap of what could come out, cheapest on top; costs are brought up to date when they surface. */
struct Heap {
  List<Cand> all;
  void push(const Cand& c) {
    size_t i = all.size();
    all.push_back(c);
    while (i > 0) {
      const size_t p = (i - 1) >> 1;
      if (all[p].err <= c.err) break;
      all[i] = all[p];
      i = p;
    }
    all[i] = c;
  }
  Cand pop() {
    const Cand top = all[0], last = all.back();
    all.pop_back();
    if (!all.empty()) {
      size_t i = 0;
      for (;;) {
        size_t k = 2 * i + 1;
        if (k >= all.size()) break;
        if (k + 1 < all.size() && all[k + 1].err < all[k].err) k++;
        if (all[k].err >= last.err) break;
        all[i] = all[k];
        i = k;
      }
      all[i] = last;
    }
    return top;
  }
};
}  // namespace

void Bounds::take(const Floats& p) {
  for (size_t i = 0; i < p.size(); i++) { const size_t k = i % 3; const double x = p[i]; if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; }
}

ThinResult thin(const List<const ThinMesh*>& meshes, double target, double lever, double tolerance, double shade, double room, bool bits) {
  Thinning T(meshes, lever, shade, room, bits);
  List<Grid>& grids = T.grids;
  List<List<uint32_t>> free(meshes.size());
  List<int> firsts;
  List<List<int>> owners;
  int total = 0;
  for (int m = 0; m < int(meshes.size()); m++) {
    const ThinMesh& mesh = *meshes[m];
    const int nv = static_cast<int>(mesh.pos->size() / 3), first = static_cast<int>(grids.size());
    firsts.push_back(first);
    List<int>& owner = owners.emplace_back(nv, -1);
    const List<int>& of = *mesh.grids;
    for (size_t k = 0; k < of.size(); k += 3) {
      Grid g;
      g.m = m, g.base = of[k], g.R = of[k + 1], g.C = of[k + 2];
      for (int v = g.base; v < g.base + g.R * g.C; v++) owner[v] = static_cast<int>(grids.size());
      g.rows.resize(g.R), g.cols.resize(g.C);
      std::iota(g.rows.begin(), g.rows.end(), 0), std::iota(g.cols.begin(), g.cols.end(), 0);
      g.sum.assign(size_t(g.R) * g.C, 0), g.gone.assign(size_t(g.R) * g.C, 0);
      g.care = mesh.care * (k / 3 < mesh.cares.size() ? mesh.cares[k / 3] : 1);
      g.sides = max(3, k / 3 < mesh.sides.size() ? mesh.sides[k / 3] : 3);
      grids.push_back(std::move(g));
    }
    const int own = static_cast<int>(grids.size()) - first;
    for (size_t k = 0; k < mesh.frame.size(); k += 3) if (const int g = mesh.frame[k]; g >= 0 && first + g < int(grids.size())) grids[first + g].fixed[mesh.frame[k + 1]].add(mesh.frame[k + 2]);
    for (size_t k = 0; k < mesh.pockets.size(); k += 4) if (const int g = mesh.pockets[k]; g >= 0 && first + g < int(grids.size())) grids[first + g].apart[mesh.pockets[k + 1]].add(int64_t(mesh.pockets[k + 2]) * 65536 + mesh.pockets[k + 3]);
    List<uint8_t> decided(own, 0);
    const List<uint32_t>& ix = *mesh.idx;
    for (size_t t = 0; t < ix.size(); t += 3) {
      const bool out = mesh.hidden && (*mesh.hidden)[t / 3];
      const int a = ix[t], b = ix[t + 1], c = ix[t + 2];
      const int gi = owner[a];
      const auto loose = [&] {
        if (out) return;
        for (int v : {a, b, c}) free[m].push_back(v);
        total++;
      };
      if (gi < 0 || owner[b] != gi || owner[c] != gi) { loose(); continue; }
      Grid& g = grids[gi];
      const int la = a - g.base, lb = b - g.base, lc = c - g.base;
      const int ra = la / g.C, rb = lb / g.C, rc = lc / g.C;
      const int ca = la % g.C, cb = lb % g.C, cc = lc % g.C;
      const int i = min(ra, min(rb, rc)), j = min(ca, min(cb, cc));
      if (max(ra, max(rb, rc)) != i + 1 || max(ca, max(cb, cc)) != j + 1) { loose(); continue; }
      // 1: to be drawn; 2: hidden under something, so it may be drawn or not, whichever is cheaper
      if (out) { if (!g.sum[i * g.C + j]) g.sum[i * g.C + j] = 2; }
      else g.sum[i * g.C + j] = 1;
      const int lo = i * g.C + j, hi = lo + g.C + 1;
      if ((la == lo || lb == lo || lc == lo) && (la == hi || lb == hi || lc == hi)) { if (g.turn.empty()) g.turn.assign(g.C, 0); g.turn[j] = 1; }
      if (!decided[gi - first]) {
        // which way round the grid was drawn: along a row and then down the columns, or the other way (whichever
        // diagonal its quads are cut by)
        g.flip = (cb - ca) * (rc - ra) - (rb - ra) * (cc - ca) < 0;
        decided[gi - first] = 1;
      }
    }
  }
  for (Grid& g : grids) {
    const Floats& p = *meshes[g.m]->pos;
    // a closed grid carries its seam twice: the last column lies on the first
    g.closed = g.C > 3;
    for (int r = 0; r < g.R && g.closed; r++) if (!same(p, P(g, r, 0), P(g, r, g.C - 1))) g.closed = false;
    g.loop = g.R > 3;
    for (int c = 0; c < g.C && g.loop; c++) if (!same(p, P(g, 0, c), P(g, g.R - 1, c))) g.loop = false;
    // quads there → prefix sums, so any block of them is counted in one step
    List<int>&s = g.sum, &e = g.gone;
    const int C = g.C;
    const List<int> q = s;
    std::fill(s.begin(), s.end(), 0);
    for (int i = 1; i < g.R; i++) for (int j = 1; j < C; j++) {
      const int was = q[(i - 1) * C + j - 1];
      s[i * C + j] = (was == 1 ? 1 : 0) + s[(i - 1) * C + j] + s[i * C + j - 1] - s[(i - 1) * C + j - 1];
      e[i * C + j] = (was == 0 ? 1 : 0) + e[(i - 1) * C + j] + e[i * C + j - 1] - e[(i - 1) * C + j - 1];
    }
  }
  const auto none = [](int, int, int) {};
  for (Grid& g : grids) total += g.tris = T.walk(g, none);
  List<Loose> loose;
  if (bits) for (int m = 0; m < int(meshes.size()); m++) for (Loose& b : pieces(m, *meshes[m]->pos, free[m])) loose.push_back(std::move(b));

  // Layers: per mesh and vertex, the grids under it and those over it by their places in `grids`
  std::unordered_map<int, int> place;
  if (room != 0) for (int m = 0; m < int(meshes.size()); m++) if (meshes[m]->id >= 0) place[meshes[m]->id] = m;
  const auto link = [&](const Opt<Lie>& lie, int m, bool lying) -> List<int> {
    if (room == 0 || !lie || !meshes[m]->nor) return {};
    List<int> out(lie->mesh.size(), -1);
    const List<int>& own = owners[m];
    for (int k = 0; k < int(out.size()); k++) {
      const int v = k / lie->per;
      if (lie->mesh[k] < 0 || own[v] < 0) continue;
      const auto o = place.find(lie->mesh[k]);
      if (o == place.end()) continue;
      out[k] = firsts[o->second] + lie->grid[k];
      grids[own[v]].layered = true;
      if (lying) grids[out[k]].on.add(own[v]);
    }
    return out;
  };
  for (int m = 0; m < int(meshes.size()); m++) T.under.push_back(link(meshes[m]->under, m, true));
  for (int m = 0; m < int(meshes.size()); m++) T.over.push_back(link(meshes[m]->over, m, false));

  Heap heap;
  for (int gi = 0; gi < int(grids.size()); gi++) {
    Grid& g = grids[gi];
    if (!g.tris) continue;
    for (int axis = 0; axis < 2; axis++) {
      const int n = axis ? g.C : g.R;
      for (int id = 1; id < n - 1; id++) {
        const double err = T.cost(g, axis, id);
        if (std::isfinite(err)) heap.push({err, T.shape, 0, gi, axis, id, 0});
        if (std::isfinite(err) && T.held) g.held[axis].set(id, err, T.shape);
      }
    }
  }
  Bounds ends;
  if (bits) for (const ThinMesh* m : meshes) ends.take(*m->pos);
  for (int i = 0; i < int(loose.size()); i++) {
    const Loose& b = loose[i];
    bool within = true;
    for (int k = 0; k < 3; k++) if (!(b.lo[k] > ends.lo[k] + 1e-6 && b.hi[k] < ends.hi[k] - 1e-6)) within = false;
    if (within) heap.push({b.half(), b.half(), 0, -1 - i, 0, 0, 0});
  }
  double worst = 0;
  int when = 0;
  Few stale;
  List<List<uint8_t>> lost(meshes.size());
  while (total > target && !heap.all.empty()) {
    Cand c = heap.pop();
    if (c.g < 0) {
      if (c.err > tolerance) break;
      const Loose& b = loose[-1 - c.g];
      lost[b.m].resize(free[b.m].size() / 3, 0);
      for (int t : b.tris) lost[b.m][t] = 1;
      total -= static_cast<int>(b.tris.size());
      if (c.err > worst) worst = c.err;
      continue;
    }
    Grid& g = grids[c.g];
    if (!g.tris) continue;
    // a line is costed again when its grid has changed, or anything has where it lies on something
    if (c.ver != g.ver || (g.layered && c.when != when)) {
      c.err = T.cost(g, c.axis, c.id);
      c.shape = T.shape;
      c.ver = g.ver;
      c.when = when;
      if (std::isfinite(c.err) && T.held) g.held[c.axis].set(c.id, c.err, c.shape);
      else g.held[c.axis].drop(c.id);
      if (!std::isfinite(c.err)) continue;
      if (!heap.all.empty() && c.err > heap.all[0].err) {
        heap.push(c);
        continue;
      }
    }
    if (c.err > tolerance) break;
    List<int>& line = c.axis ? g.cols : g.rows;
    const int k = static_cast<int>(std::find(line.begin(), line.end(), c.id) - line.begin());
    if (k <= 0 || k >= int(line.size()) - 1) continue;
    // (only the blocks either side of it change)
    const bool whole = !c.axis && g.loop && line.size() == 4;
    const int from = whole ? 0 : k - 1, lines = whole ? 2 : 1;
    const auto beside = [&](int to) { return c.axis ? T.walk(g, none, 0, static_cast<int>(g.rows.size()) - 1, from, to) : T.walk(g, none, from, to, 0, static_cast<int>(g.cols.size()) - 1); };
    const int were = beside(from + lines + 1);
    line.erase(line.begin() + from + 1, line.begin() + from + 1 + lines);
    g.ver++;
    when++;
    g.held[c.axis].drop(c.id);
    const int n = beside(from + 1) - were;
    total += n;
    g.tris += n;
    if (c.shape > worst) worst = c.shape;
    // a line of what lies on this grid that was dear for diving under it may be cheap now, and is offered again:
    // every so often, not at once (there are many, and most stay dear)
    for (int64_t d : g.on.all) if (d != c.g) stale.add(d);
    if (when % 32) continue;
    for (int64_t d : stale.all) {
      Grid& o = grids[d];
      if (!o.tris) continue;
      for (int axis = 0; axis < 2; axis++) {
        // (what is taken out of the list while it is gone through does not have the next one passed over)
        const List<Grid::Held> dear = o.held[axis].all;
        for (const Grid::Held& was : dear) {
          // not one whose shape alone keeps it out of reach for now
          if (was.shape > 2 * c.err) continue;
          const double err = T.cost(o, axis, was.id);
          if (!std::isfinite(err) || !T.held) o.held[axis].drop(was.id);
          if (std::isfinite(err) && err < 0.9 * was.err) {
            if (T.held) o.held[axis].set(was.id, err, T.shape);
            heap.push({err, T.shape, when, int(d), axis, was.id, o.ver});
          }
        }
      }
    }
    stale.all.clear();
  }
  for (size_t m = 0; m < free.size(); m++) if (!lost[m].empty()) {
    size_t n = 0;
    for (size_t i = 0; i < free[m].size(); i++) if (!lost[m][i / 3]) free[m][n++] = free[m][i];
    free[m].resize(n);
  }
  for (const Grid& g : grids) if (g.tris) T.walk(g, [&](int a, int b, int c) { for (int v : {a, b, c}) free[g.m].push_back(v); });
  return {std::move(free), total, worst};
}

}  // namespace fx::game
