#include "file.h"

#include "light.h"

namespace fx::facet {

Opt<ForFile> facetForFile(const Geometry& geometry, const Material& from, const game::GameArrays* told) {
  const bool tells = from.shading == Shading::facetTold;
  if ((!tells && from.shading != Shading::facet) || geometry.index.empty() || (tells && !told)) return {};
  const int n = int(geometry.index.size());
  // (of a game build the TypeScript has gone round each triangle so that the corner that says it is the last, which is what WebGL asks: the files are the same)
  const auto at = [&](int i, bool first) -> size_t { return geometry.index[!tells ? i : first ? i - i % 3 : i % 3 < 2 ? i + 1 : i - 2]; };
  const auto own = [&](const auto& a, int per, bool first = false) {
    std::decay_t<decltype(a)> out(a.empty() ? 0 : size_t(n) * per);
    if (!a.empty()) for (int i = 0; i < n; i++) for (int q = 0; q < per; q++) out[size_t(i) * per + q] = a[at(i, first) * per + q];
    return out;
  };
  ForFile f{.geometry = std::make_shared<Geometry>(), .material = std::make_shared<Material>()};
  Geometry& g = *f.geometry;
  g.position = own(geometry.position, 3), g.normal = own(geometry.normal, 3, true);
  if (tells) f.size = int(told->color.size()) / told->vertices(), f.color = own(told->color, f.size, true);
  else {
    const auto has = [&](size_t i) { return !geometry.color8.empty() ? geometry.color8[i] / 255.0 : double(geometry.color[i]); };
    for (int i = 0; i < n; i++) {
      const size_t v = size_t(geometry.index[i]) * 3;
      for (const double x : greyed(has(v) * from.color.r, has(v + 1) * from.color.g, has(v + 2) * from.color.b)) f.color.push_back(static_cast<uint16_t>(round(min(1, max(0, x)) * 65535)));
    }
  }
  for (const uint16_t c : f.color) g.color.push_back(float(c / 65535.0));
  g.skinIndex = own(geometry.skinIndex, 4), g.skinWeight = own(geometry.skinWeight, 4);
  const bool turned = std::any_of(geometry.morphs.begin(), geometry.morphs.end(), [](const Morph& m) { return !m.normal.empty(); });
  for (const Morph& m : geometry.morphs) {
    Morph& to = g.morphs.emplace_back(Morph{m.name, own(m.position, 3), own(m.normal, 3, true), {}});
    if (turned) to.normal.resize(size_t(n) * 3);
  }
  g.index.resize(n);
  std::iota(g.index.begin(), g.index.end(), 0u);
  g.wide = n > 65535;
  Material& plain = *f.material;
  plain.name = from.name, plain.vertexColors = true, plain.roughness = 1, plain.metalness = 0;
  plain.doubleSide = from.doubleSide, plain.transparent = from.transparent, plain.opacity = tells ? 1 : from.opacity, plain.depthWrite = from.depthWrite, plain.kind = from.kind;
  return f;
}

}  // namespace fx::facet
