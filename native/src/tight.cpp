#include "tight.h"

#include "cord.h"
#include "three/geometry.h"

namespace fx {

using flexoid::Piece;
using flexoid::Shapes;

namespace {
constexpr double FOLD = 65535;
uint16_t whole(double x) { return static_cast<uint16_t>(toInt(max(0, min(65535, round(x))))); }

struct Offsets {
  Doubles of;
  List<int16_t> at;
  double step = 0;
};
/** Offsets by name as whole numbers of 16 bits: those that do anything, how large a step is, and which they are. */
Offsets offsets(const Opt<Named<Floats>>& by, std::span<const std::string_view> names, int vertices) {
  Offsets out;
  List<const Floats*> from;
  double most = 0;
  for (size_t i = 0; by && i < names.size(); i++) {
    const Floats* d = by->find(names[i]);
    if (!d) continue;
    double far = 0;
    for (const float x : *d) far = max(far, abs(double(x)));
    if (far == 0) continue;
    out.of.push_back(double(i)), from.push_back(d), most = max(most, far);
  }
  out.at.resize(from.size() * vertices * 4), out.step = either(most, 1) / 32767;
  int16_t* to = out.at.data();
  for (const Floats* d : from)
    for (int v = 0; v < vertices; v++, to += 4) for (int k = 0; k < 3; k++) to[k] = static_cast<int16_t>(round((*d)[v * 3 + k] / out.step));
  return out;
}

/** Two bytes in one number, the first the lower. */
uint16_t pair(const List<uint8_t>& a, size_t i) { return static_cast<uint16_t>(a[i] | a[i + 1] << 8); }
}  // namespace

Piece tight(const game::GameArrays& a, std::string_view kind, std::span<const std::string_view> names) {
  const Floats &p = a.position, &n = a.normal;
  const Floats* uv = a.uv ? &*a.uv : nullptr;
  const int vertices = a.vertices(), per = vertices ? static_cast<int>(a.color.size()) / vertices : 3;
  Piece out;
  out.kind = kind, out.vertices = vertices;

  V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
  for (size_t i = 0; i < p.size(); i += 3) for (int k = 0; k < 3; k++) lo[k] = min(lo[k], double(p[i + k])), hi[k] = max(hi[k], double(p[i + k]));
  if (!vertices) lo = hi = V3{};
  const double step = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-3) / 65535;

  double u0 = 0, u1 = 0, v0 = 0, v1 = 0;
  if (uv && vertices) {
    u0 = v0 = INF, u1 = v1 = -INF;
    for (size_t i = 0; i < uv->size(); i += 2) {
      const double u = (*uv)[i], v = (*uv)[i + 1];
      u0 = min(u0, u), u1 = max(u1, u), v0 = min(v0, v), v1 = max(v1, v);
    }
  }
  const double us = max(u1 - u0, 1e-6) / 65535, vs = max(v1 - v0, 1e-6) / 65535;

  out.at.resize(size_t(vertices) * 8), out.look.resize(size_t(vertices) * 8);
  uint16_t *at = out.at.data(), *look = out.look.data();
  for (int v = 0; v < vertices; v++, at += 8, look += 8) {
    for (int k = 0; k < 3; k++) at[k] = whole((p[v * 3 + k] - lo[k]) / step);
    if (!a.skinIndex.empty()) for (int k = 0; k < 2; k++) at[4 + k] = pair(a.skinIndex, v * 4 + k * 2), at[6 + k] = pair(a.skinWeight, v * 4 + k * 2);
    else at[6] = 255;
    // (folded as `flexFold` of the shared shaders does it, over the plane z = 0)
    const double x = n[v * 3], y = n[v * 3 + 1], z = n[v * 3 + 2], s = either(abs(x) + abs(y) + abs(z), 1);
    double e = x / s, f = y / s;
    if (z < 0) {
      const double g = (1 - abs(f)) * (e >= 0 ? 1 : -1);
      f = (1 - abs(e)) * (f >= 0 ? 1 : -1), e = g;
    }
    look[0] = whole((e * 0.5 + 0.5) * FOLD), look[1] = whole((f * 0.5 + 0.5) * FOLD);
    if (uv) look[2] = whole(((*uv)[v * 2] - u0) / us), look[3] = whole(((*uv)[v * 2 + 1] - v0) / vs);
    for (int k = 0; k < 3; k++) look[4 + k] = a.color[v * per + k];
    look[7] = per > 3 ? a.color[v * per + 3] : a.inkId ? (*a.inkId)[v] : 0;
  }
  out.min = lo, out.max = hi, out.step = step, out.atlasMin = {u0, v0}, out.atlasStep = {us, vs}, out.index = a.index;

  if (a.shapes) {
    Offsets d = offsets(a.shapes, names, vertices), t = offsets(a.turns, names, vertices), c = offsets(a.tints, names, vertices);
    out.shapes = Shapes{.of = std::move(d.of), .at = std::move(d.at), .step = d.step, .turns = std::move(t.of), .turn = std::move(t.at), .turnStep = t.step, .tints = std::move(c.of), .tint = std::move(c.at), .tintStep = c.step};
  }
  return out;
}

game::GameArrays roped(const game::GameArrays& a, const props::PropCord& def, bool spread) {
  const Floats& p = a.position;
  const int n = a.vertices(), last = int(cordBones(def).size());
  const double L = def.length;
  game::GameArrays out = a;
  out.skinIndex.assign(size_t(n) * 4, 0), out.skinWeight.assign(size_t(n) * 4, 0);
  for (int v = 0; v < n; v++) {
    const double z = p[v * 3 + 2];
    uint8_t *at = &out.skinIndex[v * 4], *much = &out.skinWeight[v * 4];
    if (z >= L && (def.tip != 0 || def.opens)) { at[0] = uint8_t(last), much[0] = 255; continue; }
    const double u = min(max(z / L, 0), 1) * (last - 1), i = min(floor(u), last - 2), k = round((u - i) * 255);
    at[0] = uint8_t(i), at[1] = uint8_t(i + 1), much[0] = uint8_t(255 - k), much[1] = uint8_t(k);
  }
  if (!def.opens || !def.opens->to || spread) return out;
  Geometry g;
  g.position = p, g.index.assign(a.index.begin(), a.index.end());
  for (int v = 0; v < n; v++) {
    if (p[v * 3 + 2] < L) continue;
    const Vec3 from(p[v * 3], p[v * 3 + 1], p[v * 3 + 2] - L);
    Vec3 to = from;
    def.opens->to(from, to);
    g.position[v * 3] = float(to.x), g.position[v * 3 + 1] = float(to.y), g.position[v * 3 + 2] = float(to.z + L);
  }
  g.computeVertexNormals();
  Floats far(p.size()), turn(p.size());
  for (int v = 0; v < n; v++) {
    if (p[v * 3 + 2] < L) continue;
    for (int d = v * 3; d < v * 3 + 3; d++) far[d] = float(double(g.position[d]) - double(p[d])), turn[d] = float(double(g.normal[d]) - double(a.normal[d]));
  }
  out.shapes.emplace(), out.turns.emplace(), out.tints.reset();
  out.shapes->emplace_back(Str(OPEN), std::move(far)), out.turns->emplace_back(Str(OPEN), std::move(turn));
  return out;
}

}  // namespace fx
