#include "arms.h"

#include "pack.h"

namespace fx::game {

namespace {
/** The bones that carry an arm, by side: 1 the left, 2 the right, 0 any other. */
const std::array<uint8_t, BONE_COUNT>& ARM() {
  static const auto of = [] {
    std::array<uint8_t, BONE_COUNT> a{};
    for (Bone b : BONES()) {
      const Str& n = boneName(b);
      for (const char* part : {"UpperArm", "LowerArm", "Hand", "Thumb", "Index", "Middle", "Ring", "Little", "Deltoid", "ArmTwist"})
        if (n.find(part) != Str::npos) a[b] = startsWith(n, "Left") ? 1 : 2;
    }
    return a;
  }();
  return of;
}

/** Where each arm is cut, as the figure is built (arms straight out): metres from its middle. */
V2 cuts(const Doubles& joints) {
  const auto at = [&](Bone upper, Bone lower) {
    const double a = joints[upper * 3], b = joints[lower * 3];
    return abs(a + (b - a) * ARM_CUT);
  };
  return {at(LeftUpperArm, LeftLowerArm), at(RightUpperArm, RightLowerArm)};
}

/** One mesh, cut. */
struct Trim {
  const GameArrays& a;
  const V2 cut;
  const int nc;
  Doubles pos, nor, uv;
  List<uint8_t> ink, si, sw;
  List<uint16_t> col;
  List<int> idx;
  std::unordered_map<int64_t, int> made;

  Trim(const GameArrays& a, V2 cut) : a(a), cut(cut), nc(static_cast<int>(a.color.size() / (a.position.size() / 3))), pos(a.position.begin(), a.position.end()), nor(a.normal.begin(), a.normal.end()), si(a.skinIndex), sw(a.skinWeight), col(a.color) {
    if (a.uv) uv.assign(a.uv->begin(), a.uv->end());
    if (a.inkId) ink = *a.inkId;
  }

  // (how far past its cut a point is: the two arms are either side of the middle)
  double past(int v) const { return pos[v * 3] > 0 ? pos[v * 3] - cut[0] : -pos[v * 3] - cut[1]; }
  int copy(int from) {
    const int n = static_cast<int>(pos.size() / 3);
    const auto more = [&](auto& list, int size) { for (int k = 0; k < size; k++) { const auto x = list[from * size + k]; list.push_back(x); } };
    more(pos, 3), more(nor, 3), more(col, nc), more(si, 4), more(sw, 4);
    if (a.uv) more(uv, 2);
    if (a.inkId) more(ink, 1);
    return n;
  }
  // the point where an edge goes through the cut; its weights are those of the nearer end (they differ by a hair, and a mix of eight bones is no vertex)
  int across(int i, int j) {
    const int64_t key = i < j ? (int64_t(i) << 32) | j : (int64_t(j) << 32) | i;
    if (const auto had = made.find(key); had != made.end()) return had->second;
    const double s = past(i) / (past(i) - past(j));
    const int n = copy(s < 0.5 ? i : j);
    for (int k = 0; k < 3; k++) pos[n * 3 + k] = pos[i * 3 + k] + s * (pos[j * 3 + k] - pos[i * 3 + k]), nor[n * 3 + k] = nor[i * 3 + k] + s * (nor[j * 3 + k] - nor[i * 3 + k]);
    const double l = either(hypot(nor[n * 3], nor[n * 3 + 1], nor[n * 3 + 2]), 1);
    for (int k = 0; k < 3; k++) nor[n * 3 + k] /= l;
    pos[n * 3] = pos[i * 3] > 0 ? cut[0] : -cut[1];
    for (int k = 0; k < nc; k++) col[n * nc + k] = static_cast<uint16_t>(round(col[i * nc + k] + s * (double(col[j * nc + k]) - col[i * nc + k])));
    if (a.uv) for (int k = 0; k < 2; k++) uv[n * 2 + k] = uv[i * 2 + k] + s * (uv[j * 2 + k] - uv[i * 2 + k]);
    made.emplace(key, n);
    return n;
  }

  // The edges of the cut, joined end to end into rings. Under a sleeve is a shirt and under that an arm: the widest ring is closed, and what lies inside it is out of sight
  void cap(const List<std::pair<int, int>>& list) {
    using Spot = std::array<int, 3>;
    struct Point { Spot key; int v; };
    const auto at = [&](int v) -> Spot { return {pos[v * 3] > 0 ? 1 : 0, static_cast<int>(round(pos[v * 3 + 1] * 2e4)), static_cast<int>(round(pos[v * 3 + 2] * 2e4))}; };
    std::map<Spot, List<Point>> next;
    List<Spot> firsts;
    const auto link = [&](int p, int q) {
      const auto [to, fresh] = next.try_emplace(at(p));
      if (fresh) firsts.push_back(to->first);
      to->second.push_back({at(q), q});
    };
    for (const auto& [p, q] : list) if (at(p) != at(q)) link(p, q), link(q, p);
    struct Ring { List<int> v; double y, z, area; bool right; };
    List<Ring> rings;
    std::map<Spot, bool> done;
    for (const Spot& first : firsts) {
      if (done.count(first)) continue;
      List<int> ring;
      Spot here = first;
      Opt<Spot> before;
      for (;;) {
        done[here] = true;
        const List<Point>& ways = next.at(here);
        auto to = std::find_if(ways.begin(), ways.end(), [&](const Point& p) { return p.key != before && !done.count(p.key); });
        if (to == ways.end()) to = std::find_if(ways.begin(), ways.end(), [&](const Point& p) { return p.key == first && before && *before != first; });
        if (to == ways.end()) break;
        ring.push_back(to->v);
        if (to->key == first) break;
        before = here;
        here = to->key;
      }
      if (ring.size() < 3) continue;
      double area = 0, y = 0, z = 0;
      const double n = double(ring.size());
      for (size_t k = 0; k < ring.size(); k++) {
        const int p = ring[k], q = ring[(k + 1) % ring.size()];
        area += pos[p * 3 + 1] * pos[q * 3 + 2] - pos[q * 3 + 1] * pos[p * 3 + 2];
        y += pos[p * 3 + 1] / n;
        z += pos[p * 3 + 2] / n;
      }
      const bool right = pos[ring[0] * 3] < 0;
      rings.push_back({std::move(ring), y, z, area / 2, right});
    }
    std::stable_sort(rings.begin(), rings.end(), [](const Ring& p, const Ring& q) { return abs(q.area) < abs(p.area); });
    const auto inside = [&](const Ring& r, double y, double z) {
      bool is = false;
      for (size_t k = 0, l = r.v.size() - 1; k < r.v.size(); l = k++) {
        const double ay = pos[r.v[k] * 3 + 1], az = pos[r.v[k] * 3 + 2], by = pos[r.v[l] * 3 + 1], bz = pos[r.v[l] * 3 + 2];
        if ((az > z) != (bz > z) && y < ((by - ay) * (z - az)) / (bz - az) + ay) is = !is;
      }
      return is;
    };
    List<const Ring*> closed;
    for (const Ring& r : rings) {
      if (std::any_of(closed.begin(), closed.end(), [&](const Ring* c) { return c->right == r.right && inside(*c, r.y, r.z); })) continue;
      closed.push_back(&r);
      List<int> own;
      for (int v : r.v) own.push_back(copy(v));
      const int mid = copy(own[0]), out = r.right ? 1 : -1;
      pos[mid * 3 + 1] = r.y;
      pos[mid * 3 + 2] = r.z;
      for (int k = 0; k < nc; k++) {
        double sum = 0;
        for (int v : r.v) sum += col[v * nc + k];
        col[mid * nc + k] = static_cast<uint16_t>(round(sum / double(r.v.size())));
      }
      const auto facing = [&](int v) {
        nor[v * 3] = out, nor[v * 3 + 1] = 0, nor[v * 3 + 2] = 0;
        // (one spot of the picture: the cloth does not run on across the cut)
        if (a.uv) uv[v * 2] = uv[own[0] * 2], uv[v * 2 + 1] = uv[own[0] * 2 + 1];
      };
      for (int v : own) facing(v);
      facing(mid);
      // seen from the trunk, whichever way the ring was gone round
      for (size_t k = 0; k < own.size(); k++) {
        const int v = own[k], w = own[(k + 1) % own.size()];
        if ((r.area > 0) == (out > 0)) for (int x : {mid, v, w}) idx.push_back(x);
        else for (int x : {mid, w, v}) idx.push_back(x);
      }
    }
  }

  GameArrays done(bool close) {
    List<std::pair<int, int>> edges;
    for (size_t t = 0; t < a.index.size(); t += 3) {
      List<int> out, rim;
      for (int k = 0; k < 3; k++) {
        const int i = a.index[t + k], j = a.index[t + (k + 1) % 3];
        const bool pi = past(i) >= 0, pj = past(j) >= 0;
        if (pi) out.push_back(i);
        if (pi != pj) {
          const int n = across(i, j);
          out.push_back(n), rim.push_back(n);
        }
      }
      for (size_t k = 2; k < out.size(); k++) for (int x : {out[0], out[k - 1], out[k]}) idx.push_back(x);
      if (rim.size() == 2) edges.emplace_back(rim[0], rim[1]);
    }
    if (close) cap(edges);

    // what is left over of the vertices goes
    List<int> to(pos.size() / 3, -1), from;
    for (int v : idx) if (to[v] < 0) to[v] = static_cast<int>(from.size()), from.push_back(v);
    const auto take = [&](const auto& src, int size, auto& o) {
      using T = typename std::decay_t<decltype(o)>::value_type;
      o.reserve(from.size() * size);
      for (int v : from) for (int k = 0; k < size; k++) o.push_back(static_cast<T>(src[size_t(v) * size + k]));
    };
    GameArrays r;
    take(pos, 3, r.position), take(nor, 3, r.normal), take(col, nc, r.color), take(si, 4, r.skinIndex), take(sw, 4, r.skinWeight);
    if (a.uv) take(uv, 2, r.uv.emplace());
    if (a.inkId) take(ink, 1, r.inkId.emplace());
    for (int v : idx) r.index.push_back(to[v]);
    if (a.channels) {
      r.channels.emplace();
      for (const auto& [name, ch] : *a.channels) {
        // (the vertices no longer stand in runs of their own: each run is as long as it lasts)
        GameChannel& mine = r.channels->emplace_back(name, GameChannel{{}, ch.color, ch.grey, ch.drawn}).second;
        for (int n = 0; n < int(from.size()); n++) {
          const int v = from[n];
          bool in = false;
          for (size_t k = 0; k < ch.at.size() && !in; k += 2) in = v >= ch.at[k] && v < ch.at[k] + ch.at[k + 1];
          if (!in) continue;
          if (List<int>& at = mine.at; !at.empty() && at[at.size() - 2] + at.back() == n) at.back()++;
          else at.push_back(n), at.push_back(1);
        }
      }
    }
    return r;
  }
};
}  // namespace

List<GamePiece> armPieces(const List<GamePiece>& pieces, const Doubles& joints) {
  const V2 cut = cuts(joints);
  const auto& arm = ARM();
  List<GamePiece> out;
  for (const GamePiece& p : pieces) {
    if (!p.thing.empty() && !p.home) { out.push_back(p); continue; }
    Geometry& g = *p.geometry;
    const Floats &pos = g.position, &sw = g.skinWeight;
    List<uint8_t> side(pos.size() / 3);
    for (size_t v = 0; v < side.size(); v++) {
      V3 w{};
      for (int k = 0; k < 4; k++) w[arm[g.skinIndex[v * 4 + k]]] += sw[v * 4 + k];
      side[v] = w[1] > w[0] && w[1] > w[2] ? 1 : w[2] > w[0] ? 2 : 0;
    }
    const auto past = [&](uint32_t v) { return side[v] == 1 ? pos[v * 3] > cut[0] : pos[v * 3] < -cut[1]; };
    List<uint32_t> keep;
    for (size_t t = 0; t < g.index.size(); t += 3) {
      const uint32_t a = g.index[t], b = g.index[t + 1], c = g.index[t + 2];
      if (side[a] && side[a] == side[b] && side[a] == side[c] && (past(a) || past(b) || past(c))) for (uint32_t v : {a, b, c}) keep.push_back(v);
    }
    if (keep.size() != g.index.size()) g.setIndex(keep);
    if (!keep.empty()) out.push_back(p);
  }
  return out;
}

GameData closeArms(GameData d, const Doubles& joints) {
  const V2 cut = cuts(joints);
  d.opaque = Trim(d.opaque, cut).done(true);
  if (d.glass) d.glass = Trim(*d.glass, cut).done(false);
  if (d.face) d.face = Trim(*d.face, cut).done(false);
  d.stats.triangles = d.opaque.triangles() + (d.glass ? d.glass->triangles() : 0) + (d.face ? d.face->triangles() : 0);
  return d;
}

}  // namespace fx::game
