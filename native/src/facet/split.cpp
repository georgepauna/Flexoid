#include "split.h"

#include "../core/flat.h"
#include "../core/math.h"

namespace fx::facet {

Dense split(const std::shared_ptr<const Geometry>& given, Doubles most) {
  const Geometry& g = *given;
  Doubles p(g.position.begin(), g.position.end()), share;
  const int old = int(p.size() / 3);
  List<int> ends, from, ix(g.index.begin(), g.index.end());
  const auto apart = [&](int a, int b) { return hyp(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]); };
  for (int round = 0; round < 12; round++) {
    // (each edge that is parted is so between two corners that are there when the round begins)
    Flat<int> made(from.size());
    const int64_t n = int64_t(p.size() / 3);
    List<int> out;
    out.reserve(ix.size() * 2);
    // the corner an edge is parted at, or -1 where it is short enough
    const auto parted = [&](int a, int b) {
      if (apart(a, b) <= min(most[a], most[b])) return -1;
      const int64_t key = a < b ? a * n + b : b * n + a;
      if (const int* const was = made.find(key)) return *was;
      // (the same place from either end, and for two edges that lie on each other, which is a seam)
      const double d = either(either(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1]), p[a * 3 + 2] - p[b * 3 + 2]);
      const int u = d < 0 ? a : b, v = d < 0 ? b : a, at = int(p.size() / 3);
      const double k = 0.36 + 0.28 * chance(p[u * 3] + p[v * 3], p[u * 3 + 1] + p[v * 3 + 1], p[u * 3 + 2] + p[v * 3 + 2], 3);
      for (int q = 0; q < 3; q++) p.push_back(p[u * 3 + q] + (p[v * 3 + q] - p[u * 3 + q]) * k);
      ends.push_back(u), ends.push_back(v), share.push_back(k), from.push_back(u < old ? u : int(from[u - old])), most.push_back(double(most[u]));
      made.put(key, at);
      return at;
    };
    const auto add = [&](std::initializer_list<int> of) { for (const int v : of) out.push_back(v); };
    for (size_t t = 0; t < ix.size(); t += 3) {
      const std::array<int, 3> v{ix[t], ix[t + 1], ix[t + 2]};
      std::array<int, 3> m{};
      int many = 0, is = -1, not_ = -1;
      for (int k = 0; k < 3; k++) {
        m[k] = parted(v[k], v[(k + 1) % 3]);
        if (m[k] >= 0) many++, is = is < 0 ? k : is;
        else not_ = not_ < 0 ? k : not_;
      }
      if (!many) add({v[0], v[1], v[2]});
      else if (many == 3) add({v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]});
      else {
        // (turned so that the first side is parted, and of two the second as well)
        const int k = many == 1 ? is : (not_ + 1) % 3, a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], x = m[k], y = m[(k + 1) % 3];
        if (many == 1) add({a, x, c, x, b, c});
        else if (apart(a, y) < apart(x, c)) add({x, b, y, a, x, y, a, y, c});
        else add({x, b, y, a, x, c, x, y, c});
      }
    }
    ix = std::move(out);
    if (made.empty()) break;
  }
  if (from.empty()) return {given, {}, {}, {}};

  const auto made = std::make_shared<Geometry>();
  Geometry& to = *made;
  const int nv = int(p.size() / 3), more = int(from.size());
  // what is said of each corner, said of the new ones as well
  const auto spread = [&](const auto& a, int k, bool one = false) {
    std::decay_t<decltype(a)> out = a;
    if (a.empty()) return out;
    out.resize(size_t(nv) * k);
    using T = typename std::decay_t<decltype(a)>::value_type;
    for (int i = 0; i < more; i++) {
      const size_t v = size_t(old + i) * k, u = size_t(ends[i * 2]) * k, w = size_t(ends[i * 2 + 1]) * k;
      for (int q = 0; q < k; q++) out[v + q] = static_cast<T>(out[u + q] + (double(out[w + q]) - out[u + q]) * share[i]);
      if (!one) continue;
      const double l = either(hyp(out[v], out[v + 1], out[v + 2]), 1);
      for (int q = 0; q < 3; q++) out[v + q] = static_cast<T>(out[v + q] / l);
    }
    return out;
  };
  to.position = spread(g.position, 3), to.normal = spread(g.normal, 3, true), to.uv = spread(g.uv, 2), to.color = spread(g.color, 3), to.color8 = spread(g.color8, 3);
  if (!g.skinIndex.empty() && !g.skinWeight.empty()) {
    auto& bones = to.skinIndex = g.skinIndex;
    Floats& hung = to.skinWeight = g.skinWeight;
    bones.resize(size_t(nv) * 4), hung.resize(size_t(nv) * 4);
    List<std::pair<uint16_t, double>> sum;
    for (int i = 0; i < more; i++) {
      // the four that hold the most of it, of all that hold either end
      sum.clear();
      for (const auto& [v, much] : {std::pair{ends[i * 2], 1 - share[i]}, std::pair{ends[i * 2 + 1], double(share[i])}})
        for (int k = 0; k < 4; k++) {
          const double w = hung[size_t(v) * 4 + k] * much;
          if (w == 0) continue;
          const uint16_t bone = bones[size_t(v) * 4 + k];
          const auto has = std::find_if(sum.begin(), sum.end(), [&](const auto& x) { return x.first == bone; });
          if (has != sum.end()) has->second += w;
          else sum.emplace_back(bone, w);
        }
      std::stable_sort(sum.begin(), sum.end(), [](const auto& a, const auto& b) { return a.second > b.second; });
      if (sum.size() > 4) sum.resize(4);
      double all = 0;
      for (const auto& [bone, w] : sum) all += w;
      all = either(all, 1);
      for (size_t k = 0; k < sum.size(); k++) bones[size_t(old + i) * 4 + k] = sum[k].first, hung[size_t(old + i) * 4 + k] = float(sum[k].second / all);
    }
  }
  for (const Morph& m : g.morphs) to.morphs.push_back({m.name, spread(m.position, 3), spread(m.normal, 3), spread(m.color, 3)});
  to.index.assign(ix.begin(), ix.end());
  to.wide = nv > 65535;
  return {made, std::move(from), std::move(ends), std::move(share)};
}

}  // namespace fx::facet
