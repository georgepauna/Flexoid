#include "hidden.h"

#include "../core/math.h"

namespace fx::game {

namespace {
/** How differently a cover may be skinned (`apart`) and still be one from further off than `reach`. */
constexpr double WITH = 0.6;

}  // namespace

double apart(const CoverMesh& m, int v, const CoverMesh& c, int q) {
  if (!m.si || !m.sw || !c.si || !c.sw) return 2;
  double d = 0;
  for (int k = 0; k < 4; k++) {
    const int bone = (*m.si)[v * 4 + k];
    const double w = (*m.sw)[v * 4 + k];
    double other = 0;
    for (int j = 0; j < 4; j++) if ((*c.si)[q * 4 + j] == bone) other += (*c.sw)[q * 4 + j];
    d += max(0.0, w - other);
  }
  return 2 * d;
}

namespace {
/** A set of pieces as a flag for each, for the rays. */
struct Flags {
  List<uint8_t> on;
  explicit Flags(const PieceSet& of) { for (int p : of) { if (p >= int(on.size())) on.resize(p + 1, 0); on[p] = 1; } }
  bool has(int p) const { return p < int(on.size()) && on[p]; }
};
}  // namespace

Field::Field(const List<CoverMesh>& meshes, double width) : h(width) {
  V3 hi{-INF, -INF, -INF};
  for (const CoverMesh& m : meshes) {
    const Floats& p = *m.pos;
    for (size_t i = 0; i < p.size(); i += 3) for (int a = 0; a < 3; a++) {
      if (p[i + a] < lo[a]) lo[a] = p[i + a];
      if (p[i + a] > hi[a]) hi[a] = p[i + a];
    }
  }
  ok = std::isfinite(lo[0]);
  if (!ok) return;
  // (cells half as wide, where that is not too many of them: a ray meets a quarter of the triangles in each)
  const auto many = [&](double w) { V3 of{}; for (int a = 0; a < 3; a++) of[a] = floor((hi[a] - lo[a]) / w + 2) + 1; return of; };
  const V3 halved = many(h / 2);
  if (halved[0] * halved[1] * halved[2] < 3e6) h = h / 2;
  const V3 cells = many(h);
  for (int a = 0; a < 3; a++) lo[a] -= h;
  if (cells[0] * cells[1] * cells[2] > 8e6) { ok = false; return; }
  for (int a = 0; a < 3; a++) n[a] = static_cast<int>(cells[a]);
  const int nx = n[0], ny = n[1], nz = n[2];
  int nt = 0;
  for (const CoverMesh& m : meshes) if (m.solid) nt += static_cast<int>(m.idx->size() / 3);
  tri.assign(size_t(nt) * 4, 0), tPiece.assign(nt, 0), free.assign(nt, 0), geo.assign(size_t(nt) * GEO, 0);
  const int N = nx * ny * nz;
  start.assign(N + 1, 0);
  List<int> span(size_t(nt) * 6);
  int id = 0;
  for (int mi = 0; mi < int(meshes.size()); mi++) {
    const CoverMesh& m = meshes[mi];
    if (!m.solid) continue;
    const Floats& p = *m.pos;
    const List<uint32_t>& ix = *m.idx;
    for (size_t t = 0; t < ix.size(); t += 3, id++) {
      const int a = ix[t], b = ix[t + 1], c = ix[t + 2], q = id * 6;
      double* g = geo.data() + size_t(id) * GEO;
      tri[id * 4] = mi, tri[id * 4 + 1] = a, tri[id * 4 + 2] = b, tri[id * 4 + 3] = c;
      tPiece[id] = m.piece[a];
      free[id] = !m.loose.empty() && (m.loose[a] || m.loose[b] || m.loose[c]) ? 1 : 0;
      for (int k = 0; k < 3; k++) {
        const double u = p[a * 3 + k], v = p[b * 3 + k], w = p[c * 3 + k];
        g[k] = u, g[3 + k] = v - u, g[6 + k] = w - u;
        span[q + k] = cell(min(u, v, w), k);
        span[q + 3 + k] = cell(max(u, v, w), k);
      }
      const double x = g[4] * g[8] - g[5] * g[7], y = g[5] * g[6] - g[3] * g[8], z = g[3] * g[7] - g[4] * g[6];
      g[9] = x, g[10] = y, g[11] = z;
      g[12] = max(1e-18, 0.3 * hyp(x, y, z));
      for (int z = span[q + 2]; z <= span[q + 5]; z++) for (int y = span[q + 1]; y <= span[q + 4]; y++) for (int x = span[q]; x <= span[q + 3]; x++) start[x + nx * (y + ny * z) + 1]++;
    }
  }
  for (int i = 0; i < N; i++) start[i + 1] += start[i];
  List<int> fill(start.begin(), start.end() - 1);
  bucket.assign(start[N], {0, 0});
  for (int i = 0, q = 0; i < nt; i++, q += 6) for (int z = span[q + 2]; z <= span[q + 5]; z++) for (int y = span[q + 1]; y <= span[q + 4]; y++) for (int x = span[q]; x <= span[q + 3]; x++) bucket[fill[x + nx * (y + ny * z)]++].t = i;
  for (int c = 0; c < N; c++) for (int k = start[c + 1] - 1; k >= start[c]; k--) bucket[k].next = k + 1 < start[c + 1] && tPiece[bucket[k].t] == tPiece[bucket[k + 1].t] ? bucket[k + 1].next : k + 1;
  seen.assign(nt, -1);
}

PieceSet lyingOn(Field& field, const List<CoverMesh>& meshes, const PieceSet& thin, double touch, double share) {
  const Flags thinned(thin);
  std::unordered_map<int, int> all, on;
  for (const CoverMesh& m : meshes) {
    if (!m.solid) continue;
    const Floats &p = *m.pos, &n = *m.nor;
    for (int v = 0; v < int(m.piece.size()); v++) {
      const int me = m.piece[v];
      if (!thinned.has(me)) continue;
      all[me]++;
      bool found = false;
      field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], n[v * 3], n[v * 3 + 1], n[v * 3 + 2], touch, me, [&](int piece, double, bool, int, double, double) { return found = !thinned.has(piece); });
      if (found) on[me]++;
    }
  }
  PieceSet out;
  for (const auto& [id, n] : all) { const auto o = on.find(id); if ((o == on.end() ? 0 : o->second) >= share * n) out.insert(id); }
  return out;
}

namespace {
/** Points, for whoever asks whether one is nearer than a cell is wide. */
class Near {
  double wide;
  int bits = 0;
  List<V3> at;
  List<int> start;
  int64_t cell(double x) const { return static_cast<int64_t>(floor(x / wide)); }
  /** (two cells may share a list: a point too many is only one more that is too far) */
  size_t list(int64_t x, int64_t y, int64_t z) const { return size_t((uint64_t(x) * 73856093u ^ uint64_t(y) * 19349663u ^ uint64_t(z) * 83492791u) * 0x9E3779B97F4A7C15u >> (64 - bits)); }

 public:
  explicit Near(double wide) : wide(wide) {}
  void add(double x, double y, double z) { at.push_back({x, y, z}); }
  void done() {
    for (bits = 4; (size_t(1) << bits) < at.size(); bits++) {}
    start.assign((size_t(1) << bits) + 1, 0);
    const auto mine = [&](const V3& p) { return list(cell(p[0]), cell(p[1]), cell(p[2])); };
    for (const V3& p : at) start[mine(p) + 1]++;
    for (size_t i = 1; i < start.size(); i++) start[i] += start[i - 1];
    List<int> fill(start.begin(), start.end() - 1);
    List<V3> sorted(at.size());
    for (const V3& p : at) sorted[fill[mine(p)]++] = p;
    at = std::move(sorted);
  }
  bool any(double x, double y, double z, double most) const {
    const double m2 = most * most;
    const int64_t X = cell(x), Y = cell(y), Z = cell(z);
    for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
      const size_t l = list(X + a, Y + b, Z + c);
      for (int i = start[l]; i < start[l + 1]; i++) {
        const double ex = at[i][0] - x, ey = at[i][1] - y, ez = at[i][2] - z;
        if (ex * ex + ey * ey + ez * ez < m2) return true;
      }
    }
    return false;
  }
};
}  // namespace

struct Covers::Own {
  Field& field;
  const List<CoverMesh>& meshes;
  const double reach, far, same, flat;
  const V2 margin;
  CoverResult result;
  bool asked = false;
  PieceSet was;
  /** By corner of each mesh how wide a strip it wants kept. */
  List<Floats> keep;
  /** What each corner's rays met: how many pieces over it, under it and in all, and which, from a place in one list on. */
  List<List<int>> met;
  List<int> pool;
  /**
   * By triangle of each mesh, for the middles of its sides and its own: 0 where nobody has looked, the number of a piece
   * that covers it and one more, BARE where none does, or BUT where one would that is skipped.
   */
  static constexpr int BARE = -1, BUT = -2;
  List<List<std::array<int, 4>>> looked;

  Own(Field& field, const List<CoverMesh>& meshes, double reach, V2 margin, double far) : field(field), meshes(meshes), reach(reach), far(far), same(margin[0] * 0.002), flat(reach / 5), margin(margin) {}
  void look(const PieceSet& skipped);
};

/**
 * `skipped`: what is not there. What was found the last time holds for every corner and every triangle that none of
 * the pieces concerns that are there now and were not, or the other way round.
 */
void Covers::Own::look(const PieceSet& skipped) {
  const Flags skip(skipped);
  PieceSet turned;
  for (const int p : skipped) if (!was.count(p)) turned.insert(p);
  for (const int p : was) if (!skipped.count(p)) turned.insert(p);
  const bool back = asked && std::any_of(was.begin(), was.end(), [&](int p) { return !skipped.count(p); });
  const Flags other(turned);
  const bool first = !asked;
  Over& over = result.over;
  List<int> hits, above, round;
  double slide = 0, near = INF;
  int nearest = -1, spot = -1;
  bool faced = false;
  // every piece of another mesh a ray met, each where it was nearest
  struct Met { int piece; double t; int tri; double u, w; };
  List<Met> met;
  int mine = -1;
  const auto note = [&](int piece, double t, int tri, double u, double w) {
    if (field.tri[tri] == mine) return;
    size_t k = 0;
    while (k < met.size() && met[k].piece != piece) k++;
    if (k == met.size()) met.push_back({piece, t, tri, u, w});
    else if (t < met[k].t) met[k].t = t, met[k].tri = tri, met[k].u = u, met[k].w = w;
  };
  const auto touch = [&](Touch& to, int v) {
    for (int s = 0; s < TOUCH; s++) {
      int k = -1;
      for (int j = 0; j < int(met.size()); j++) if (met[j].t < (k < 0 ? INF : met[k].t)) k = j;
      const int o = v * TOUCH + s;
      if (k < 0) {
        to.tri[o] = -1, to.at[o * 3] = to.at[o * 3 + 1] = to.at[o * 3 + 2] = 0;
        continue;
      }
      to.tri[o] = met[k].tri;
      to.at[o * 3] = float(met[k].u);
      to.at[o * 3 + 1] = float(met[k].w);
      to.at[o * 3 + 2] = float(met[k].t);
      met[k].t = INF;
    }
    met.clear();
  };
  /**
   * How many pieces cover a point for good. Leaves in `above` every piece over it, hanging cloth
   * included, and in `slide` how differently the nearest-moving cover is skinned (0..2).
   */
  const auto probe = [&](const CoverMesh& m, int v, double x, double y, double z, double dx, double dy, double dz, int me) -> int {
    hits.clear();
    above.clear();
    slide = 2;
    near = INF;
    nearest = spot = -1;
    faced = false;
    met.clear();
    double off = INF, offSlide = 2;
    int offMesh = -1, offSpot = -1;
    field.cast(x, y, z, dx, dy, dz, far, me, [&](int piece, double t, bool behind, int tri, double u, double w) {
      // a surface drawn twice in one place (both faces of a vane) covers nothing: each would hide the other
      if (t < same) return;
      if (!includes(round, piece)) round.push_back(piece);
      if (skip.has(piece)) return;
      if (t > reach) {
        if (!behind || field.free[tri / 4] || t >= off) return;
        const double d = apart(m, v, meshes[field.tri[tri]], field.tri[tri + 1]);
        if (d <= WITH) off = t, offMesh = field.tri[tri], offSpot = field.tri[tri + 1], offSlide = d;
        return;
      }
      if (!behind) {
        if (t < flat && !field.free[tri / 4]) faced = true;
        return;
      }
      if (!includes(above, piece)) above.push_back(piece);
      if (field.free[tri / 4]) return;
      note(piece, t, tri, u, w);
      if (!includes(hits, piece)) hits.push_back(piece);
      if (t < near) near = t, nearest = field.tri[tri], spot = field.tri[tri + 1];
      const double d = apart(m, v, meshes[field.tri[tri]], field.tri[tri + 1]);
      if (d < slide) slide = d;
    });
    if (!hits.empty() || offMesh < 0) return static_cast<int>(hits.size());
    near = off;
    nearest = offMesh;
    spot = offSpot;
    slide = offSlide;
    return 1;
  };
  /** Whether a point is covered at all: by which piece, as `looked` has it. A cover from further off is one for some corners and not for others: then this is said of corner `v` alone. */
  bool alone = false;
  const auto covers = [&](const CoverMesh& m, int v, double x, double y, double z, double dx, double dy, double dz, int me) -> int {
    int by = BARE, off = 0;
    alone = false;
    field.cast(x, y, z, dx, dy, dz, far, me, [&](int piece, double t, bool behind, int tri, double, double) {
      if (t < same || !behind || field.free[tri / 4]) return false;
      if (t > reach) {
        alone = true;
        if (off || apart(m, v, meshes[field.tri[tri]], field.tri[tri + 1]) > WITH) return false;
      }
      if (skip.has(piece)) by = BUT;
      else if (t > reach) off = piece + 1;
      else { off = piece + 1, alone = false; return true; }
      return false;
    });
    return off ? off : by;
  };
  // (counted a piece at a time, most of its corners being under the same few)
  List<std::pair<int64_t, int>> counts;
  const auto count = [&](int64_t key, int n) {
    for (auto& [k, c] : counts) if (k == key) { c += n; return; }
    counts.emplace_back(key, n);
  };
  const auto counted = [&] { for (const auto& [k, c] : counts) over[k] += c; counts.clear(); };
  const size_t many = meshes.size();
  if (first) for (auto* l : {&result.hidden, &result.layers, &result.down}) l->resize(many);
  if (first) result.gap.resize(many), result.by.resize(many), result.at.resize(many), result.under.resize(many), result.above.resize(many), keep.resize(many), this->met.resize(many), looked.resize(many);
  for (int mi = 0; mi < int(many); mi++) {
    const CoverMesh& m = meshes[mi];
    mine = mi;
    const Floats &p = *m.pos, &n = *m.nor;
    const List<uint32_t>& ix = *m.idx;
    const int nv = static_cast<int>(p.size() / 3), nt = static_cast<int>(ix.size());
    Touch &below = result.under[mi], &up = result.above[mi];
    List<uint8_t> &lay = result.layers[mi], &lies = result.down[mi], &out = result.hidden[mi];
    Floats &clear = result.gap[mi], &keep = this->keep[mi];
    List<int> &who = result.by[mi], &where = result.at[mi], &from = this->met[mi];
    auto& looked = this->looked[mi];
    if (first) {
      for (Touch* t : {&below, &up}) t->tri.assign(size_t(nv) * TOUCH, -1), t->at.assign(size_t(nv) * TOUCH * 3, 0);
      lay.assign(nv, 0), clear.assign(nv, std::numeric_limits<float>::infinity()), who.assign(nv, -1), where.assign(nv, -1), lies.assign(nv, 0), from.assign(nv, -1), keep.assign(nv, 0);
      looked.assign(nt / 3, {0, 0, 0, 0});
    }
    if (!m.solid || !(reach != 0)) {
      out.assign(nt / 3, 0);
      for (int t = 0; t < nt; t += 3) if (skip.has(m.piece[ix[t]])) out[t / 3] = 1;
      continue;
    }
    bool any = false, anew = first;
    int counting = -1;
    for (int v = 0; v < nv; v++) {
      const int me = m.piece[v];
      if (!first) {
        // (as it was, unless one that comes or goes is on its rays, or is its own)
        const int* const had = from[v] < 0 ? nullptr : pool.data() + from[v];
        if (!other.has(me) && (!had || std::none_of(had + 3, had + 3 + had[0] + had[1] + had[2], [&](int q) { return other.has(q); }))) { any = any || lay[v]; continue; }
        anew = true;
        if (me != counting) counted(), counting = me;
        if (had) {
          for (int k = 0; k < had[0]; k++) count(had[3 + k] * PAIR + me, -1);
          for (int k = 0; k < had[1]; k++) count(me * PAIR + had[3 + had[0] + k], -1);
        }
        from[v] = -1, met.clear(), touch(up, v), touch(below, v);
        lay[v] = 0, clear[v] = std::numeric_limits<float>::infinity(), who[v] = where[v] = -1, lies[v] = 0;
      }
      if (skip.has(me)) continue;
      if (me != counting) counted(), counting = me;
      const double x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2];
      round.clear();
      int k = probe(m, v, x, y, z, n[v * 3], n[v * 3 + 1], n[v * 3 + 2], me);
      const double close = near;
      const int which = nearest, there = spot;
      if (faced) lies[v] = 1;
      touch(up, v);
      const int at = int(pool.size());
      pool.insert(pool.end(), {int(above.size()), 0, 0}), pool.insert(pool.end(), above.begin(), above.end());
      for (int q : above) count(q * PAIR + me, 1);
      // and downwards: a stripe narrower than the cloth's own grid has none of the cloth's vertices under it
      above.clear();
      const bool hangs = !m.loose.empty() && m.loose[v];
      field.cast(x, y, z, -double(n[v * 3]), -double(n[v * 3 + 1]), -double(n[v * 3 + 2]), reach, me, [&](int piece, double t, bool behind, int tri, double u, double w) {
        if (!includes(round, piece)) round.push_back(piece);
        if (skip.has(piece)) return;
        // the other face of a wall (a lining inside a shell) is under this one as well: thinned, neither may come through the other.
        // Under cloth that hangs free that is all there is, half of `reach` off or less: the other face of its own sheet,
        // and hanging cloth of its own part (the skirt under the band round its hem)
        if (t >= same && (!hangs || (t < reach / 2 && field.free[tri / 4] && (behind || (m.kin >= 0 && meshes[field.tri[tri]].kin == m.kin))))) note(piece, t, tri, u, w);
        if (!behind && !includes(above, piece)) above.push_back(piece);
      });
      touch(below, v);
      for (int q : above) count(me * PAIR + q, 1);
      if (round.empty() && above.empty() && pool.size() == size_t(at) + 3) pool.resize(at);
      else from[v] = at, pool[at + 1] = int(above.size()), pool[at + 2] = int(round.size()), pool.insert(pool.end(), above.begin(), above.end()), pool.insert(pool.end(), round.begin(), round.end());
      if (hangs) k = 0;
      lay[v] = static_cast<uint8_t>(min(3, k));
      if (k) {
        clear[v] = float(close);
        who[v] = which;
        where[v] = there;
        any = true;
        keep[v] = float(margin[0] + (margin[1] - margin[0]) * min(1.0, slide / 0.6));
      }
    }
    counted();
    // a triangle can have every corner under something and still show in the middle: look there too
    if (!first && !anew) for (int t = 0; t < nt && !anew; t += 3) {
      const auto& l = looked[t / 3];
      for (const int s : l) if ((s > 0 && other.has(s - 1)) || (s == BUT && back)) anew = true;
    }
    if (!anew) continue;
    out.assign(nt / 3, 0);
    for (int t = 0; t < nt; t += 3) if (skip.has(m.piece[ix[t]])) out[t / 3] = 1;
    if (!any) continue;
    // every bare point, in cells the size of the widest strip
    Near bare(margin[1]);
    for (int v = 0; v < nv; v++) if (!lay[v] && !skip.has(m.piece[v])) bare.add(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]);
    // (the middle of a side is that of the next triangle's as well)
    struct Side { int a = -1, b = -1, by = 0; };
    List<Side> sides(size_t(1) << 12);
    List<uint8_t> inside(nt / 3, 0);
    for (int t = 0; t < nt; t += 3) {
      const int a = ix[t], b = ix[t + 1], c = ix[t + 2], me = m.piece[a];
      if (out[t / 3] || !lay[a] || !lay[b] || !lay[c]) continue;
      bool covered = true;
      for (int s = 0; s < 4 && covered; s++) {
        const double wa = s == 3 ? 1.0 / 3 : s == 0 ? 0 : 0.5, wb = s == 3 ? 1.0 / 3 : s == 1 ? 0 : 0.5, wc = 1 - wa - wb;
        const auto mid = [&](const Floats& f, int q) { return f[a * 3 + q] * wa + f[b * 3 + q] * wb + f[c * 3 + q] * wc; };
        const double x = mid(p, 0), y = mid(p, 1), z = mid(p, 2);
        int& by = looked[t / 3][s];
        if (by == 0 || (by > 0 && other.has(by - 1)) || (by == BUT && back)) {
          const int d = s == 0 ? b : s == 1 ? c : a, e = s == 0 ? c : s == 1 ? a : b;
          Side& side = sides[size_t(std::min(d, e) * 31 + std::max(d, e)) & (sides.size() - 1)];
          if (s < 3 && side.a == std::min(d, e) && side.b == std::max(d, e) && m.piece[d] == me) by = side.by;
          else {
            double dx = mid(n, 0), dy = mid(n, 1), dz = mid(n, 2);
            const double l = either(hyp(dx, dy, dz), 1);
            dx /= l, dy /= l, dz /= l;
            by = covers(m, a, x, y, z, dx, dy, dz, me);
            if (s < 3 && !alone) side = {std::min(d, e), std::max(d, e), by};
          }
        }
        if (by < 0) covered = false, bare.add(x, y, z);
      }
      if (covered) inside[t / 3] = 1;
    }
    bare.done();
    List<int8_t> deep(nv, -1);
    const auto isDeep = [&](int v) {
      if (deep[v] < 0) deep[v] = !bare.any(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], keep[v]);
      return deep[v] == 1;
    };
    for (int t = 0; t < nt; t += 3) if (inside[t / 3] && isDeep(ix[t]) && isDeep(ix[t + 1]) && isDeep(ix[t + 2])) out[t / 3] = 1;
  }
  asked = true;
  was = skipped;
}

Covers::Covers(Field& field, const List<CoverMesh>& meshes, double reach, V2 margin, double far) : own(std::make_unique<Own>(field, meshes, reach, margin, far)) {}
Covers::~Covers() = default;
const CoverResult& Covers::result() const { return own->result; }
const CoverResult& Covers::without(const PieceSet& skip) {
  if (!own->asked || own->was != skip) own->look(skip);
  return own->result;
}

CoverResult findCovered(Field& field, const List<CoverMesh>& meshes, double reach, V2 margin, const PieceSet& skip, double far) {
  Covers covers(field, meshes, reach, margin, far);
  covers.without(skip);
  return std::move(covers.own->result);
}

List<Floats> settle(const List<CoverMesh>& meshes, Field& full, const Over& over, double cell, double gap, double most, const List<Floats>* sunk) {
  // which piece belongs over which, and how deep in the stack each one is. Two that run through
  // each other (tufts of a beard, a knot) are over each other in turns: those are left as they are,
  // unless one is much the smaller: a badge whose rim is sunk into the plate it sits on.
  int pieces = 0;
  for (const CoverMesh& m : meshes) for (int p : m.piece) pieces = max(pieces, p + 1);
  List<int> size(pieces, 0);
  for (const CoverMesh& m : meshes) for (int p : m.piece) size[p]++;
  struct Link { int n, p, q; };
  List<Link> links;
  for (const auto& [key, n] : over) {
    const int p = static_cast<int>(key / PAIR), q = static_cast<int>(key % PAIR);
    if (n < 3) continue;
    const auto back = over.find(q * PAIR + p);
    if (n < 4 * (back == over.end() ? 0 : back->second) && size[p] * 3 > size[q]) continue;
    links.push_back({n, p, q});
  }
  // a ring has no order (the trouser leg over the boot's trim, the trim over the cuff, the cuff over the
  // leg): the surest links go in first, and one that would close a ring is left out
  std::stable_sort(links.begin(), links.end(), [](const Link& a, const Link& b) { return a.n != b.n ? a.n > b.n : a.p != b.p ? a.p < b.p : a.q < b.q; });
  List<List<int>> below(pieces);
  const auto isOver = [&](int p, int q) {
    List<int> stack{p};
    PieceSet seen{p};
    while (!stack.empty()) {
      const int at = stack.back();
      stack.pop_back();
      for (int r : below[at]) {
        if (r == q) return true;
        if (seen.insert(r).second) stack.push_back(r);
      }
    }
    return false;
  };
  for (const Link& l : links) if (!isOver(l.q, l.p)) below[l.p].push_back(l.q);
  // (0 for what has nothing under it)
  List<int> rank(pieces, -1);
  const std::function<int(int)> depthOf = [&](int p) {
    if (rank[p] >= 0) return rank[p];
    int r = 0;
    for (int q : below[p]) r = max(r, depthOf(q) + 1);
    return rank[p] = r;
  };
  for (int p = 0; p < pieces; p++) depthOf(p);
  List<Floats> lift(meshes.size());
  for (size_t mi = 0; mi < meshes.size(); mi++) {
    if (sunk) { lift[mi] = (*sunk)[mi]; for (float& d : lift[mi]) d = -d; }
    else lift[mi].assign(meshes[mi].pos->size() / 3, 0);
  }
  Field field(meshes, cell);
  // triangles of the pieces that have something under them, lowest first
  struct Todo { int mesh, t, depth; };
  List<Todo> order;
  for (int mi = 0; mi < int(meshes.size()); mi++) {
    const CoverMesh& m = meshes[mi];
    if (!m.solid) continue;
    for (int t = 0; t < int(m.idx->size()); t += 3) if (const int r = rank[m.piece[(*m.idx)[t]]]) order.push_back({mi, t, r});
  }
  std::stable_sort(order.begin(), order.end(), [](const Todo& a, const Todo& b) { return a.depth < b.depth; });
  // within one piece every triangle is measured before any of it moves
  List<Floats> want = lift;
  size_t at = 0;
  const auto flush = [&](size_t to) {
    for (; at < to; at++) {
      const auto& [mi, t, depth] = order[at];
      const List<uint32_t>& ix = *meshes[mi].idx;
      for (int k = 0; k < 3; k++) lift[mi][ix[t + k]] = want[mi][ix[t + k]];
    }
  };
  int current = -1;
  const List<int>& T = field.tri;
  List<std::pair<int, double>> was, found;
  // A point of a triangle has to stand at least so high: its corners go up by the least that does it,
  // each by its share of the point. Nothing ever comes down again, so what held before still holds.
  const auto raise = [&](Floats& w, int a, int b, int c, double wa, double wb, double wc, double need) {
    const double shortBy = min(need, 2 * most) - (w[a] * wa + w[b] * wb + w[c] * wc);
    if (!(shortBy > 0)) return;
    const double k = shortBy / (wa * wa + wb * wb + wc * wc);
    w[a] = float(w[a] + k * wa);
    w[b] = float(w[b] + k * wb);
    w[c] = float(w[c] + k * wc);
  };
  for (size_t o = 0; o < order.size(); o++) {
    const int mi = order[o].mesh, t = order[o].t;
    const CoverMesh& m = meshes[mi];
    const Floats &p = *m.pos, &n = *m.nor;
    const List<uint32_t>& ix = *m.idx;
    const int me = m.piece[ix[t]];
    if (me != current) flush(o), current = me;
    const List<int>& under = below[me];
    const int a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    // from well under the surface outwards, and from further under where the surface goes down itself
    const double lo = most - min(0.0, double(lift[mi][ix[t]]), double(lift[mi][ix[t + 1]]), double(lift[mi][ix[t + 2]]));
    // points a centimetre apart: a coarse triangle is looked at in more places than a fine one
    const auto edge = [&](int a, int b) { return hyp(double(p[a]) - p[b], double(p[a + 1]) - p[b + 1], double(p[a + 2]) - p[b + 2]); };
    const int N = static_cast<int>(max(3.0, min(8.0, ceil(max(edge(a, b), edge(b, c), edge(c, a)) / (5 * gap)))));
    for (int i = 0; i <= N; i++) for (int j = 0; j <= N - i; j++) {
      const double wa = double(i) / N, wb = double(j) / N, wc = double(N - i - j) / N;
      double need = -INF;
      double dx = n[a] * wa + n[b] * wb + n[c] * wc, dy = n[a + 1] * wa + n[b + 1] * wb + n[c + 1] * wc, dz = n[a + 2] * wa + n[b + 2] * wb + n[c + 2] * wc;
      const double l = hyp(dx, dy, dz);
      if (l < 1e-6) continue;
      dx /= l, dy /= l, dz /= l;
      // what is found at `lo` is level with the surface
      const double x = p[a] * wa + p[b] * wb + p[c] * wc - dx * lo, y = p[a + 1] * wa + p[b + 1] * wb + p[c + 1] * wc - dy * lo, z = p[a + 2] * wa + p[b + 2] * wb + p[c + 2] * wc - dz * lo;
      // the thinned build first, which is quick to ask: at most points every layer has room as it is
      Floats& to = want[mi];
      const double stood = to[ix[t]] * wa + to[ix[t + 1]] * wb + to[ix[t + 2]] * wc;
      found.clear();
      field.cast(x, y, z, dx, dy, dz, lo + most, me, [&](int piece, double d, bool behind, int tri, double u, double w) {
        if (!behind || !includes(under, piece)) return;
        // where that layer ends up once it has been moved itself
        const Floats& up = lift[T[tri]];
        const double h = d - lo + up[T[tri + 1]] * (1 - u - w) + up[T[tri + 2]] * u + up[T[tri + 3]] * w + gap;
        if (h > stood) found.emplace_back(piece, h);
      });
      if (found.empty()) continue;
      // in the full build: this piece's own surface on the ray, and the layers that were under it there.
      // Looked for well above where the surface is now: a fold that was thinned away stood out from here, and so did the fold under it
      double own = lo;
      was.clear();
      full.cast(x, y, z, dx, dy, dz, lo + 4 * most, -1, [&](int piece, double d, bool behind, int, double, double) {
        if (!behind) return;
        if (piece == me) { if (d > own) own = d; }
        else if (includes(under, piece)) was.emplace_back(piece, d);
      });
      for (const auto& [piece, h] : found) {
        if (h <= need) continue;
        for (const auto& [q, d] : was) if (q == piece && d < own) { need = h; break; }
      }
      raise(to, ix[t], ix[t + 1], ix[t + 2], wa, wb, wc, need);
    }
  }
  flush(order.size());
  return lift;
}

}  // namespace fx::game
