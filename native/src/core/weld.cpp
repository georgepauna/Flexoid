#include "weld.h"

#include <unordered_map>
#include <unordered_set>

#include "solid.h"

namespace fx {

Fn<bool(const Vec3&)> within(const Tube& tube, Fn<void(Vec3& p, double k, double theta, double t)> warp, double more) {
  return [f = solid(tube), c0 = tube.ring(0).c, &tube, warp = std::move(warp), more](const Vec3& p) {
    const double s = tube.s0 + (p.x - c0.x) * tube.axis.x + (p.y - c0.y) * tube.axis.y + (p.z - c0.z) * tube.axis.z;
    if (s <= tube.s0 || s >= tube.s1) return false;
    const double off = f(p);
    if (!warp || off > 0.03) return off < more;
    // (what the warp does to the tube's own point on the way out to this one)
    const double t = (s - tube.s0) / tube.length;
    const Vec3 c = tube.ring(t).c;
    Vec3 d = p;
    const double l = d.sub(c).length();
    if (l < 1e-6) return true;
    d.multiplyScalar(1 / l);
    Vec3 q = p;
    q.addScaledVector(d, -off);
    const double r = q.distanceTo(c);
    warp(q, 0, atan2(d.dot(tube.v), d.dot(tube.u)), t);
    return off < more + q.sub(c).dot(d) - r;
  };
}

namespace {

/** An edge of a hole's rim: its two points the way round the triangle that went had them, and that triangle. */
struct Edge { int a, b, t; };

/** Two points as one number. */
int64_t pair(int64_t a, int64_t b) { return (a << 26) + b; }
template <class Points> Vec3 at(const Points& P, int v) { return Vec3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
int gridOf(const List<int>& G, int v) {
  for (int k = 0; k < int(G.size()); k += 3) if (v >= G[k] && v < G[k] + G[k + 1] * G[k + 2]) return k;
  return -1;
}
/** Sets of numbers that are joined two at a time. */
class Sets {
 public:
  int find(int a) {
    int r = a;
    for (auto b = up.find(r); b != up.end(); b = up.find(r)) r = b->second;
    for (auto b = up.find(a); b != up.end() && b->second != r; b = up.find(a)) a = std::exchange(b->second, r);
    return r;
  }
  void join(int a, int b) {
    a = find(a), b = find(b);
    if (a != b) up[a] = b;
  }

 private:
  std::unordered_map<int, int> up;
};

/** Where a point is, so that points that lie on each other are one. */
struct Place {
  double x, y, z;
  bool operator==(const Place&) const = default;
};
struct PlaceHash {
  // (0 and -0 are one place, and have one hash)
  size_t operator()(const Place& p) const {
    const std::hash<double> h;
    size_t a = h(p.x);
    a = a * 0x9e3779b97f4a7c15u + h(p.y);
    return a * 0x9e3779b97f4a7c15u + h(p.z);
  }
};

struct Hole {
  /** The triangles that go, in the order they were found. */
  List<int> gone;
  List<Edge> loop;
};

/**
 * The hole a limb leaves in the surface it stands on. Of the triangles `tris` (places in `I`) every one with a
 * corner that is `buried` goes, and of a grid the whole quad (a block of quads, in a grid that has been thinned):
 * a grid stays a grid with a hole in it. Only the largest piece that hangs together goes, and its rim is given edge
 * by edge, the way round. Nothing where there is no such hole, or where its rim is not one plain loop. `open`: the
 * middle of the hole may be gone already (left out as hidden), and the edge round that is not its rim.
 */
template <class Points, class Index, class Buried> Opt<Hole> hole(const Points& P, const List<int>& G, const Index& I, const List<int>& tris, Buried&& buried, bool open = false) {
  // the quad of a grid that a triangle is half of, as one number (-1: of no grid)
  const auto cell = [&](int t) -> int64_t {
    const int k = gridOf(G, int(I[t]));
    if (k < 0) return -1;
    const int C = G[k + 2], a = int(I[t]) - G[k], b = int(I[t + 1]) - G[k], c = int(I[t + 2]) - G[k], N = G[k + 1] * C;
    if (b < 0 || b >= N || c < 0 || c >= N) return -1;
    return (int64_t(k / 3) << 32) + int64_t(min(min(a / C, b / C), c / C)) * 65536 + min(min(a % C, b % C), c % C);
  };
  std::unordered_set<int64_t> cells;
  List<int> gone;
  std::unordered_set<int> went;
  for (const int t : tris)
    if (buried(int(I[t])) || buried(int(I[t + 1])) || buried(int(I[t + 2]))) {
      if (went.insert(t).second) gone.push_back(t);
      const int64_t k = cell(t);
      if (k >= 0) cells.insert(k);
    }
  for (const int t : tris) if (!went.contains(t) && cells.contains(cell(t))) went.insert(t), gone.push_back(t);
  if (gone.empty()) return {};

  // points that lie on each other are one (a seam is drawn twice), and of what goes, only the piece that hangs together
  std::unordered_map<Place, int, PlaceHash> ids;
  std::unordered_map<int, int> ones;
  const auto one = [&](int v) -> int {
    const auto known = ones.find(v);
    if (known != ones.end()) return known->second;
    const int c = ids.try_emplace(Place{P[v * 3], P[v * 3 + 1], P[v * 3 + 2]}, v).first->second;
    ones[v] = c;
    return c;
  };
  Sets piece;
  for (const int t : gone)
    for (int k = 1; k < 3; k++) {
      const int a = one(int(I[t])), b = one(int(I[t + k]));
      piece.join(a, b);
    }
  // (the largest; of two that are as large, the one that was found first)
  std::unordered_map<int, int> sizes;
  for (const int t : gone) sizes[piece.find(one(int(I[t])))]++;
  int main = -1, most = 0;
  for (const int t : gone) {
    const int of = piece.find(one(int(I[t])));
    if (sizes[of] > most) most = sizes[of], main = of;
  }
  std::erase_if(gone, [&](int t) { return piece.find(one(int(I[t]))) != main; });

  // the rim: the edges that only one of the triangles gone has, each the way that triangle goes round
  List<int64_t> order;
  std::unordered_map<int64_t, Edge> edges;
  for (const int t : gone)
    for (int k = 0; k < 3; k++) {
      const int a = int(I[t + k]), b = int(I[t + (k + 1) % 3]);
      const int64_t id = pair(one(a), one(b));
      if (edges.insert_or_assign(id, Edge{a, b, t}).second) order.push_back(id);
    }
  int first = -1;
  std::unordered_map<int, Edge> next;
  for (const int64_t k : order) {
    const Edge& e = edges.at(k);
    const int a = int(k >> 26), b = int(k & ((1 << 26) - 1));
    if (edges.contains(pair(b, a)) || (open && buried(e.a) && buried(e.b))) continue;
    if (!next.try_emplace(a, e).second) return {};
    if (first < 0) first = a;
  }
  if (first < 0) return {};
  List<Edge> loop;
  for (int a = first;;) {
    const auto e = next.find(a);
    if (e == next.end() || loop.size() >= next.size()) return {};
    loop.push_back(e->second);
    if ((a = one(e->second.b)) == first) break;
  }
  if (loop.size() != next.size() || loop.size() < 3) return {};
  return Hole{std::move(gone), std::move(loop)};
}

/** A ring the way round that a rim goes. */
template <class Points> List<int> round(const Points& P, const List<Edge>& loop, const List<int>& ring) {
  const auto newell = [&](const List<int>& vs) {
    Vec3 out;
    for (size_t k = 0; k < vs.size(); k++) {
      const Vec3 p = at(P, vs[k]), q = at(P, vs[(k + 1) % vs.size()]);
      out.x += (p.y - q.y) * (p.z + q.z);
      out.y += (p.z - q.z) * (p.x + q.x);
      out.z += (p.x - q.x) * (p.y + q.y);
    }
    return out;
  };
  List<int> rim;
  for (const Edge& e : loop) rim.push_back(e.a);
  return newell(rim).dot(newell(ring)) < 0 ? List<int>(ring.rbegin(), ring.rend()) : ring;
}

/**
 * The band between a hole's rim and a limb's ring: from the place on the rim nearest the ring's first point, a step
 * along whichever of the two keeps it shortest. `twin(k, e)`: the point the band has at the ring's `k`th, beside the edge `e`.
 */
template <class Points, class Twin> List<int> zip(const Points& P, const List<Edge>& loop, const List<int>& R, Twin&& twin) {
  const int m = int(loop.size()), n = int(R.size());
  List<int> band;
  int i0 = 0;
  double least = INF;
  const Vec3 start = at(P, R[0]);
  for (int i = 0; i < m; i++) {
    const double d = at(P, loop[i].a).distanceToSquared(start);
    if (d < least) least = d, i0 = i;
  }
  for (int i = 0, k = 0; i < m || k < n;) {
    const Edge& e = loop[(i0 + i) % m];
    const bool along = k >= n || (i < m && at(P, e.b).distanceToSquared(at(P, R[k % n])) <= at(P, e.a).distanceToSquared(at(P, R[(k + 1) % n])));
    // (`twin` makes points, and makes them in this order)
    if (along) {
      const int v = twin(k % n, e);
      band.insert(band.end(), {e.a, e.b, v}), i++;
    } else {
      const int v = twin((k + 1) % n, e), w = twin(k % n, e);
      band.insert(band.end(), {e.a, v, w}), k++;
    }
  }
  return band;
}

}  // namespace

int weld(Sink& sink, const List<int>& ring, int from, int to, const Fn<bool(const Vec3&)>& under, bool later) {
  Doubles& P = sink.pos;
  List<int>& I = sink.idx;
  const List<int>& G = sink.grids;
  const int n = int(ring.size());
  Vec3 mid;
  for (const int v : ring) mid.add(at(P, v));
  mid.divideScalar(n);
  double reach = 0;
  for (const int v : ring) reach = max(reach, at(P, v).distanceTo(mid));
  reach = 1.5 * reach + 0.01;
  // (what is known of each point, and in which order it was asked)
  std::unordered_map<int, bool> state;
  List<int> asked;
  const auto buried = [&](int v) -> bool {
    const auto known = state.find(v);
    if (known != state.end()) return known->second;
    const Vec3 p = at(P, v);
    const bool b = p.distanceTo(mid) < reach && under(p);
    state[v] = b, asked.push_back(v);
    return b;
  };
  List<int> near;
  const double far = pow(reach + 0.03, 2);
  for (int t = from; t < to; t += 3)
    for (int k = 0; k < 3; k++)
      if (at(P, I[t + k]).distanceToSquared(mid) < far) {
        near.push_back(t);
        break;
      }
  // (every point is asked, where the answers are kept for later)
  if (later) for (const int t : near) for (int k = 0; k < 3; k++) buried(I[t + k]);
  Opt<Hole> h = hole(P, G, I, near, buried);
  if (!h) return 0;
  List<int>& gone = h->gone;
  const List<Edge>& loop = h->loop;
  // the sides of a seam of the surface: what of the hole hangs together by its points, and not only by where they are
  Sets side;
  for (const int t : gone) for (int k = 1; k < 3; k++) side.join(I[t], I[t + k]);
  const List<int> R = round(P, loop, ring);

  // what the surface is at a point of the ring, read off the triangle gone that is nearest it: its texture run on
  // to there (`uv`), and its normal
  const auto read = [&](int v, Opt<int> of, V2* uv, Vec3* nor) {
    int best = -1;
    double least = INF;
    Vec3 q = at(P, v);
    for (const int t : gone) {
      if (of && side.find(I[t]) != *of) continue;
      const int a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const double d = (P[a] + P[b] + P[c]) / 3 - q.x, e = (P[a + 1] + P[b + 1] + P[c + 1]) / 3 - q.y, f = (P[a + 2] + P[b + 2] + P[c + 2]) / 3 - q.z;
      if (d * d + e * e + f * f < least) least = d * d + e * e + f * f, best = t;
    }
    const int a = I[best], b = I[best + 1], c = I[best + 2];
    const Vec3 p = at(P, a), e1 = at(P, b).sub(p), e2 = at(P, c).sub(p);
    q.sub(p);
    const double d11 = e1.dot(e1), d12 = e1.dot(e2), d22 = e2.dot(e2), q1 = q.dot(e1), q2 = q.dot(e2), det = either(d11 * d22 - d12 * d12, 1);
    V3 w;
    w[1] = (d22 * q1 - d12 * q2) / det;
    w[2] = (d11 * q2 - d12 * q1) / det;
    w[0] = 1 - w[1] - w[2];
    if (uv) for (int k = 0; k < 2; k++) (*uv)[k] = w[0] * sink.uv[a * 2 + k] + w[1] * sink.uv[b * 2 + k] + w[2] * sink.uv[c * 2 + k];
    if (nor) {
      nor->set(0, 0, 0);
      int k = 0;
      for (const int x : {a, b, c}) nor->addScaledVector(at(sink.nor, x), max(0.0, w[k++]));
      nor->normalize();
    }
  };
  // one normal at the ring for the limb and for the band: between the limb's own and the surface's
  List<Vec3> normals;
  for (const int v : R) {
    Vec3 N;
    read(v, {}, nullptr, &N);
    N.add(at(sink.nor, v)).normalize();
    N.toArray(sink.nor, v * 3);
    normals.push_back(N);
  }
  // a point of the ring as the band has it, on one side of a seam of the surface
  std::unordered_map<int64_t, int> made;
  List<List<int>> twins(R.size());
  const auto twin = [&](int k, int of) -> int {
    const auto [place, fresh] = made.try_emplace(pair(k, of), sink.count());
    if (!fresh) return place->second;
    const int r = R[k], v = place->second;
    V2 uv{};
    read(r, of, &uv, nullptr);
    const Vec3 p = at(P, r);
    sink.pos.insert(sink.pos.end(), {p.x, p.y, p.z});
    sink.nor.insert(sink.nor.end(), {normals[k].x, normals[k].y, normals[k].z});
    sink.uv.insert(sink.uv.end(), {uv[0], uv[1]});
    for (int j = 0; j < 4; j++) {
      const int si = sink.si[r * 4 + j];
      const double sw = sink.sw[r * 4 + j];
      sink.si.push_back(si), sink.sw.push_back(sw);
    }
    twins[k].push_back(v);
    return v;
  };
  const List<int> band = zip(P, loop, R, [&](int k, const Edge& e) { return twin(k, side.find(e.a)); });

  if (later) {
    int v0 = std::numeric_limits<int>::max(), v1 = -1;
    for (int t = from; t < to; t++) v0 = min(v0, I[t]), v1 = max(v1, I[t]);
    std::erase_if(asked, [&](int v) { return !state[v]; });
    sink.sews.push_back({.ring = R, .twins = std::move(twins), .buried = std::move(asked), .from = v0, .to = v1 + 1});
    return 0;
  }

  // a build that thins its grids by what may be lost keeps the rows and columns the band hangs on
  std::unordered_set<int64_t> held;
  const auto hold = [&](int v) {
    const int g = gridOf(G, v);
    if (g < 0) return;
    const int l = v - G[g], C = G[g + 2];
    for (int axis = 0; axis < 2; axis++) {
      const int line = axis ? l % C : l / C;
      if (held.insert((int64_t(g / 3) << 20) + (axis << 18) + line).second) sink.frame.insert(sink.frame.end(), {g / 3, axis, line});
    }
  };
  for (const Edge& e : loop) hold(e.a), hold(e.b);
  for (const int v : R) hold(v);

  // What went is filled from the end of the range, which so stays one stretch, and the gap that leaves after it
  // by the band and then from the end of the list: nothing is moved but what fills a hole.
  int end = to;
  std::sort(gone.begin(), gone.end(), std::greater<>());
  for (const int t : gone) {
    end -= 3;
    if (t != end) for (int k = 0; k < 3; k++) I[t + k] = I[end + k];
  }
  const int many = int(band.size());
  for (int k = 0; k < many; k++) {
    if (k < to - end) I[end + k] = band[k];
    else I.push_back(band[k]);
  }
  for (int w = end + many; w < to; w += 3) {
    const int last = int(I.size()) - 3;
    if (last < to) {
      I.resize(w);
      break;
    }
    for (int k = 0; k < 3; k++) I[w + k] = I[last + k];
    I.resize(last);
  }
  return int(gone.size()) * 3;
}

List<uint32_t> sewLater(const Floats& P, const List<int>& G, const Floats& uv, const List<uint32_t>& I, const Sew& s) {
  std::vector<uint8_t> drawn(P.size() / 3);
  for (const uint32_t v : I) drawn[v] = 1;
  List<int> ks, ring;
  for (int k = 0; k < int(s.ring.size()); k++) if (drawn[s.ring[k]]) ks.push_back(k), ring.push_back(s.ring[k]);
  if (ks.size() < 3) return I;
  const std::unordered_set<int> under(s.buried.begin(), s.buried.end());
  List<int> tris;
  const auto of = [&](uint32_t v) { return int(v) >= s.from && int(v) < s.to; };
  const int n = int(I.size());
  for (int t = 0; t < n; t += 3) if (of(I[t]) && of(I[t + 1]) && of(I[t + 2])) tris.push_back(t);
  const Opt<Hole> h = hole(P, G, I, tris, [&](int v) { return under.contains(v); }, true);
  if (!h) return I;
  const List<int> band = zip(P, h->loop, ring, [&](int j, const Edge& e) {
    // (of the points made at this one of the ring's, the one whose texture is the rim's there)
    int best = -1;
    double least = INF;
    for (const int v : s.twins[ks[j]]) {
      const double d = pow(double(uv[v * 2]) - uv[e.a * 2], 2) + pow(double(uv[v * 2 + 1]) - uv[e.a * 2 + 1], 2);
      if (d < least) least = d, best = v;
    }
    return best;
  });
  const std::unordered_set<int> gone(h->gone.begin(), h->gone.end());
  List<uint32_t> out;
  out.reserve(I.size() - gone.size() * 3 + band.size());
  for (int t = 0; t < n; t += 3) if (!gone.contains(t)) out.insert(out.end(), {I[t], I[t + 1], I[t + 2]});
  out.insert(out.end(), band.begin(), band.end());
  return out;
}

}  // namespace fx
