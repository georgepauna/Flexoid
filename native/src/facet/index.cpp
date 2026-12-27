#include "index.h"

#include "../core/flat.h"
#include "../core/math.h"
#include "../game/hidden.h"
#include "../three/math.h"
#include "cut.h"
#include "../parts/folds.h"
#include "paint.h"
#include "split.h"

#include <bit>
#include <deque>

namespace fx::facet {
using body::HeadGrid;
using game::CoverMesh, game::Field, game::GamePiece, game::PAIR, game::TOUCH;
namespace {

/** What a bone's flesh is, for how big its triangles are. */
enum At : uint8_t { AtBody, AtHead, AtHand, AtFoot };
const std::array<At, BONE_COUNT>& AT() {
  static const auto of = [] {
    std::array<At, BONE_COUNT> a{};
    for (Bone b : BONES()) {
      const Str& n = boneName(b);
      const auto ends = [&](std::string_view e) { return n.size() >= e.size() && n.compare(n.size() - e.size(), e.size(), e) == 0; };
      const auto in = [&](const char* s) { return n.find(s) != Str::npos; };
      a[b] = n == "Head" ? AtHead : in("Thumb") || in("Index") || in("Middle") || in("Ring") || in("Little") || ends("Hand") ? AtHand : ends("Foot") || ends("Toes") ? AtFoot : AtBody;
    }
    return a;
  }();
  return of;
}
/** What a thing is made of, as far as the look goes. */
struct Stuff {
  /**
   * How long an edge wants to be, by where it is (body, head, hand, foot), in metres on a figure of reference size.
   * Edges shorter than this are drawn together, so most of what stays is a quarter longer.
   */
  std::array<double, 4> edge;
  /** How far a tone lies off its colour, lighter or darker, and warmer or colder. */
  V2 tone;
  /** How far a corner stands out of the smooth form or in, for the light to find one triangle and not the next (metres). */
  double crumple;
  /** How much paint shows on it (`MUCH`). */
  int paint;
  /** How far each triangle is turned to the light by chance, on what lies in folds and wrinkles. */
  double tilt;
};
constexpr Stuff SKIN{{0.062, 0.02, 0.0205, 0.032}, {0.2, 0.05}, 0, 1, 0}, HAIR{{0.034, 0.026, 0.026, 0.026}, {0.46, 0.07}, 0.004, 3, 0.16}, LEATHER{{0.05, 0.032, 0.02, 0.031}, {0.46, 0.12}, 0.006, 3, 0.18},
  METAL{{0.042, 0.032, 0.018, 0.032}, {0.5, 0.04}, 0, 2, 0.1}, CLOTH{{0.084, 0.038, 0.022, 0.034}, {0.36, 0.1}, 0.006, 3, 0.12};
constexpr std::array<double, 4> BEARD{0.022, 0.0185, 0.022, 0.022}, THING{0.033, 0.033, 0.033, 0.033};
const Stuff& like(const Str& kind) {
  return kind == "skin" || kind == "eye" ? SKIN : kind == "hair" || kind == "fur" ? HAIR : kind == "metal" || kind == "mail" || kind == "glass" || kind == "plastic" || kind == "glow" ? METAL : kind == "leather" || kind == "rubber" ? LEATHER : CLOTH;
}

/** How light a triangle of cloth is by its fold and by chance: what both darken is no darker than this makes it, or it would be black, on dark cloth, beside one that is light. */
double soft(double t) { return t < 0.8 ? 0.8 * pow(t / 0.8, 0.35) : t; }
/** Of the hair of a head the locks are what is seen: less of what sets one triangle apart from the next. */
double calm(const GamePiece& p) { return p.key.rfind("hair", 0) == 0 ? 0.5 : 1; }

/** How much of the smooth form there is in the way a triangle faces. Neighbours differ gently so, and a fold is light on one side and dark on the other as it was. */
constexpr double SOFT = 0.6;

/** A sash, a hem, a belt: how long an edge may be on cloth so broad, for it to be of many triangles as the cloth beside it is. A strap has room for one, and is a row of them, light and dark; what is narrower still is a cord. */
double sash(double broad) { return broad < 0.013 ? 1 : broad < 0.035 ? 0.036 : max(0.034, 0.5 * broad); }
/** What is carried, by how broad it is: a blade is a row of small ones, a shield is of bigger. */
double carried(double b) { return clamp(0.2 * b, THING[AtBody], 0.05); }
/** How broad a piece is: neither its length nor its thickness. */
double broadness(const GamePiece& p) {
  const Floats& pos = p.geometry->position;
  double lo[3] = {INFINITY, INFINITY, INFINITY}, hi[3] = {-INFINITY, -INFINITY, -INFINITY};
  for (size_t i = 0; i < pos.size(); i++) lo[i % 3] = min(lo[i % 3], double(pos[i])), hi[i % 3] = max(hi[i % 3], double(pos[i]));
  double size[3] = {hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]};
  std::sort(size, size + 3);
  return size[1];
}
/** How long an edge is on cloth that hangs: a fold is of a few triangles beside each other. */
constexpr double FOLD = 0.06;
/** Of a triangle, how light the folds it hangs in have it, by its middle; nothing for cloth in none. */
Fn<double(int a, int b, int c)> falling(const GamePiece& p, int count, const Dense& made) {
  const List<int>& folds = p.sink->folds;
  const Doubles& among = p.sink->among;
  if (folds.empty()) return {};
  Floats at(size_t(count) * 3);
  List<int> of(count, -1);
  const size_t old = count - made.share.size();
  for (size_t i = 0; i < folds.size(); i += 4) for (int v = folds[i]; v < folds[i + 1]; v++) { of[v] = int(i); for (int q = 0; q < 3; q++) at[v * 3 + q] = float(among[v * 3 + q]); }
  for (size_t i = 0; i < made.share.size(); i++) { const int u = made.ends[i * 2], w = made.ends[i * 2 + 1]; of[old + i] = of[u]; for (int q = 0; q < 3; q++) at[(old + i) * 3 + q] = float(lerp(at[u * 3 + q], at[w * 3 + q], made.share[i])); }
  return [&folds, at = std::move(at), of = std::move(of)](int a, int b, int c) {
    if (of[a] < 0 || of[b] != of[a] || of[c] != of[a]) return 1.0;
    const int n = folds[of[a] + 2];
    const bool round = folds[of[a] + 3];
    const double x = at[a * 3];
    const auto near = [&](int v) { return at[v * 3] - (round ? n * fx::round((at[v * 3] - x) / n) : 0); };
    const auto mid = [&](int q) { return (double(at[a * 3 + q]) + at[b * 3 + q] + at[c * 3 + q]) / 3; };
    return parts::folds::shade(parts::folds::foldAt(parts::folds::folds(n, round), (x + near(b) + near(c)) / 3, mid(1)), mid(2));
  };
}
/** By corner of hair: which way it runs there, which is down the rows. */
Floats running(const GamePiece& p, int count, const List<int>& made) {
  if (!startsWith(p.key, "hair")) return {};
  const List<int>& g = p.sink->grids;
  const Floats& pos = p.geometry->position;
  Floats out(size_t(count) * 3);
  for (size_t k = 0; k < g.size(); k += 3) {
    const int base = g[k], R = g[k + 1], C = g[k + 2];
    for (int v = base; v < base + R * C; v++) {
      const int r = (v - base) / C, a = (r ? v - C : v) * 3, b = (r < R - 1 ? v + C : v) * 3;
      const double x = double(pos[b]) - pos[a], y = double(pos[b + 1]) - pos[a + 1], z = double(pos[b + 2]) - pos[a + 2], l = hyp(x, y, z);
      if (l > 1e-6) out[v * 3] = float(x / l), out[v * 3 + 1] = float(y / l), out[v * 3 + 2] = float(z / l);
    }
  }
  for (size_t k = 0, at = count - made.size(); k < made.size(); k++, at++) for (int q = 0; q < 3; q++) out[at * 3 + q] = out[size_t(made[k]) * 3 + q];
  return out;
}
/** A grid of a piece: its first corner, how many it has, and how broad it is, across its narrow way and its long one; and whether that is down its rows, as a sash's end hangs and a hem does not. */
struct Way { int base, n; double narrow, most; bool down; };
List<Way> grids(const GamePiece& p) {
  const List<int>& g = p.sink->grids;
  const Floats& pos = p.geometry->position;
  List<Way> out;
  for (size_t k = 0; k < g.size(); k += 3) {
    const int base = g[k], R = g[k + 1], C = g[k + 2];
    const auto across = [&](int n, int m, int a, int b) {
      double wide = 0;
      for (int r = 0; r < n; r++) {
        V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
        for (int c = 0; c < m; c++) for (int q = 0; q < 3; q++) {
          const double x = pos[size_t(base + r * a + c * b) * 3 + q];
          lo[q] = min(lo[q], x), hi[q] = max(hi[q], x);
        }
        wide = max(wide, hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
      }
      return wide;
    };
    const double wide = across(R, C, C, 1), long_ = across(C, R, 1, C);
    out.push_back({base, R * C, min(wide, long_), max(wide, long_), long_ > wide});
  }
  return out;
}

/** Smooth noise about 0, from -1 to 1, in cells `h` wide: what is at the corners of a cell is kept for the next that is asked, which is mostly in it too. */
struct Noise {
  double h, n;
  V3 cell{NaN, NaN, NaN};
  std::array<double, 8> at{};

  double operator()(double x, double y, double z) {
    const double X = floor(x / h), Y = floor(y / h), Z = floor(z / h), fx = x / h - X, fy = y / h - Y, fz = z / h - Z;
    if (cell != V3{X, Y, Z}) {
      cell = {X, Y, Z};
      for (int i = 0; i < 8; i++) at[i] = chance(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2), n);
    }
    double sum = 0;
    for (int i = 0; i < 8; i++) sum += (i & 1 ? fx : 1 - fx) * (i & 2 ? fy : 1 - fy) * (i & 4 ? fz : 1 - fz) * at[i];
    return 2 * sum - 1;
  }
};

/** Triangles so many times bigger than close to have no room for a pupil, or for the corners of an eye. */
constexpr double PLAIN = 1.7;
/** The parts of a face that are kept apart from its skin: the two lips, the dark of the mouth, the teeth, and what is behind an eye. */
constexpr int LIP_LOW = 1, LIP_UP = 2, MOUTH = 3, TEETH = 4, EYE = 5;

/** An isle in what is covered, and the highest number of a cover round it. */
struct Isle { List<int> of; int by = 0; };
/** The isles in what is covered: corners with nothing over them that hang together, no further across than `most`. */
List<Isle> isles(const List<uint32_t>& ix, const Floats& p, const List<uint8_t>& below, const List<uint16_t>& clad, double most) {
  const int n = int(clad.size());
  List<int> to(n), shore(n);
  std::iota(to.begin(), to.end(), 0);
  const auto root = [&](int v) { while (to[v] != v) v = to[v] = to[to[v]]; return v; };
  for (size_t t = 0; t < ix.size(); t++) {
    const int v = ix[t], w = ix[t % 3 < 2 ? t + 1 : t - 2];
    if (below[v] && below[w]) continue;
    if (!below[v] && !below[w]) { if (const int a = root(v), b = root(w); a != b) to[a] = b; }
    else if (!below[v]) shore[v] = std::max(shore[v], int(clad[w]));
    else shore[w] = std::max(shore[w], int(clad[v]));
  }
  // (nearly all of them are the mainland, or far from any shore: only of what has a shore and is small is a list made)
  struct Land { V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF}; int by = 0, first = 0, at = -1; };
  List<Land> lands;
  List<int> at(n, -1);
  for (int v = 0; v < n; v++) {
    if (below[v]) continue;
    int& k = at[root(v)];
    if (k < 0) k = int(lands.size()), lands.push_back({.first = v});
    Land& l = lands[k];
    l.by = std::max(l.by, shore[v]);
    for (int q = 0; q < 3; q++) { const double x = p[size_t(v) * 3 + q]; if (x < l.lo[q]) l.lo[q] = x; if (x > l.hi[q]) l.hi[q] = x; }
  }
  List<Isle> out;
  bool any = false;
  for (Land& l : lands) if (l.by && hyp(l.hi[0] - l.lo[0], l.hi[1] - l.lo[1], l.hi[2] - l.lo[2]) < most) l.at = int(out.size()), out.push_back({{}, l.by}), any = true;
  if (any) for (int v = 0; v < n; v++) if (!below[v]) if (const int k = lands[at[root(v)]].at; k >= 0) out[k].of.push_back(v);
  return out;
}
/** By corner of a mesh the sides that end there: a side by its place in the list of triangles, as that from the corner there to the next of its triangle. */
struct Sides {
  List<int> from, of;
  Sides(const List<uint32_t>& ix, int nv) : from(nv + 1), of(ix.size() * 2) {
    for (const uint32_t v : ix) from[v + 1] += 2;
    for (int v = 0; v < nv; v++) from[v + 1] += from[v];
    List<int> to(from.begin(), from.end() - 1);
    for (int t = 0; t < int(ix.size()); t++) of[to[ix[t]]++] = t, of[to[ix[t]]++] = t % 3 ? t - 1 : t + 2;
  }
};
/** Which corners lie as far as each says from every one that says 0, along the sides. */
List<uint8_t> inside(const List<uint32_t>& ix, const Floats& p, const Floats& edge, const Sides& sides) {
  Floats far = edge;
  // twelve times over all sides, one after another; but of those only the ones that can bring an end of theirs nearer: where one has been since, or the two were unlike to begin with
  List<uint64_t> now(ix.size() / 64 + 1), next(now.size());
  const auto set = [](List<uint64_t>& bits, int t) { bits[t >> 6] |= uint64_t(1) << (t & 63); };
  bool more = false;
  for (int t = 0; t < int(ix.size()); t++) if (far[ix[t]] != far[ix[t % 3 < 2 ? t + 1 : t - 2]]) set(now, t), more = true;
  for (int pass = 0; more && pass < 12; pass++) {
    more = false;
    for (size_t i = 0; i < now.size(); i++)
      while (now[i]) {
        const int t = int(i) * 64 + std::countr_zero(now[i]);
        now[i] &= now[i] - 1;
        const size_t v = ix[t], w = ix[t % 3 < 2 ? t + 1 : t - 2];
        const double d = hyp(double(p[v * 3]) - p[w * 3], double(p[v * 3 + 1]) - p[w * 3 + 1], double(p[v * 3 + 2]) - p[w * 3 + 2]);
        for (const auto& [a, b] : {std::pair{v, w}, std::pair{w, v}}) {
          if (!(far[a] > far[b] + d) || std::exchange(far[a], float(far[b] + d)) == far[a]) continue;
          for (int k = sides.from[a]; k < sides.from[a + 1]; k++) if (const int s = sides.of[k]; s > t) set(now, s); else set(next, s), more = true;
        }
      }
    now.swap(next);
  }
  List<uint8_t> in(far.size());
  for (size_t v = 0; v < far.size(); v++) in[v] = edge[v] != 0 && far[v] >= edge[v] ? 1 : 0;
  return in;
}
/** Which way each triangle faces for the light. (What a face shape moves is lit by its flat sides, which are worked out anew as it moves.) */
Floats waysOf(const Facets& f, const Floats& nor, double K, double coarse) {
  const Floats& p = f.pos;
  const List<int>& tri = f.tri;
  Floats out(tri.size());
  const double soft = f.geometry->morphs.empty() ? SOFT : 0, tilt = (like(f.piece->material->kind).tilt * calm(*f.piece)) / sqrt(coarse);
  for (size_t t = 0; t < tri.size(); t += 3) {
    const int a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const double ux = double(p[b]) - p[a], uy = double(p[b + 1]) - p[a + 1], uz = double(p[b + 2]) - p[a + 2], vx = double(p[c]) - p[a], vy = double(p[c + 1]) - p[a + 1], vz = double(p[c + 2]) - p[a + 2];
    V3 n{uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx}, m;
    const double l = either(hyp(n[0], n[1], n[2]), 1);
    for (double& x : n) x /= l;
    if (!f.planes.empty() && f.planes[t / 3]) { for (int q = 0; q < 3; q++) out[t + q] = float(n[q]); continue; }
    for (int q = 0; q < 3; q++) m[q] = (double(nor[a + q]) + nor[b + q] + nor[c + q]) / 3;
    const double along = n[0] * m[0] + n[1] * m[1] + n[2] * m[2];
    // (where the two faces of a sheet meet, the smooth form goes no one way)
    if (soft != 0 && along > 0.4) for (int q = 0; q < 3; q++) n[q] += soft * m[q];
    const double k = either(hyp(n[0], n[1], n[2]), 1);
    const auto at = [&](int q) { return (double(p[a + q]) + p[b + q] + p[c + q]) / K; };
    for (int q = 0; q < 3; q++) n[q] = n[q] / k + (tilt != 0 ? tilt * (2 * chance(at(0), at(1), at(2), 11 + q) - 1) : 0);
    const double e = either(hyp(n[0], n[1], n[2]), 1);
    for (int q = 0; q < 3; q++) out[t + q] = float(n[q] / e);
  }
  return out;
}

/** Which way each corner faces by the big triangles round it: at a hem the fine mesh has it by the fold under it, and that is down. */
Floats outward(const Floats& p, const List<int>& tri, const Floats& was) {
  Floats out(p.size()), all(p.size() / 3);
  for (size_t t = 0; t < tri.size(); t += 3) {
    const int a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const double ux = double(p[b]) - p[a], uy = double(p[b + 1]) - p[a + 1], uz = double(p[b + 2]) - p[a + 2], vx = double(p[c]) - p[a], vy = double(p[c + 1]) - p[a + 1], vz = double(p[c + 2]) - p[a + 2];
    const double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hyp(x, y, z);
    for (const int v : {a, b, c}) out[v] = float(out[v] + x), out[v + 1] = float(out[v + 1] + y), out[v + 2] = float(out[v + 2] + z), all[v / 3] = float(all[v / 3] + l);
  }
  for (size_t v = 0; v < all.size(); v++) {
    const double l = hyp(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]);
    const bool own = l > 0.2 * all[v] && l > 0;
    for (int q = 0; q < 3; q++) out[v * 3 + q] = own ? float(out[v * 3 + q] / l) : was[v * 3 + q];
  }
  return out;
}

/** The colour of a painted skin over a triangle, as light. */
V3 sample(const DataTexture& map, const Floats& uv, int a, int b, int c) {
  V3 out{0, 0, 0};
  const int width = map.width, height = map.height, N = 6;
  double ub = uv[b * 2], uc = uv[c * 2];
  int n = 0;
  const double ua = uv[a * 2];
  // (over the seam at the back of the head)
  if (ub - ua > 0.5) ub--; else if (ua - ub > 0.5) ub++;
  if (uc - ua > 0.5) uc--; else if (ua - uc > 0.5) uc++;
  for (int i = 0; i < N; i++)
    for (int j = 0; j < N - i; j++) {
      const double p = (i + 1.0 / 3) / N, q = (j + 1.0 / 3) / N, r = 1 - p - q, u = ua * r + ub * p + uc * q, v = uv[a * 2 + 1] * r + uv[b * 2 + 1] * p + uv[c * 2 + 1] * q;
      const int x = int(min(width - 1, floor((u - floor(u)) * width))), y = int(clamp(floor(v * height), 0, height - 1));
      const size_t o = (size_t(y) * width + x) * 4;
      for (int k = 0; k < 3; k++) out[k] += pow(map.data[o + k] / 255.0, 2.2);
      n++;
    }
  for (double& x : out) x /= n;
  return out;
}

/**
 * An eye: the white as a fan that goes in under the lids, on it the iris round a dark middle. A bright eye gives a
 * little light of its own, as much as its colour is strong; a dark one none.
 */
/** How far an eye glows, by its colour: a strong and clear one does, up to 1. */
double glowing(const V3& iris) { const double strong = max(iris[0], iris[1], iris[2]); return smoothstep(0.3, 0.9, strong) * saturate((strong - min(iris[0], iris[1], iris[2])) * 1.6); }
Facets eyes(const GamePiece& p, const FacetFace& who, double K, bool plain) {
  const HeadGrid& grid = *who.grid;
  const auto& eye = grid.eye;
  const Floats &from = p.geometry->position, &P = grid.P;
  const List<int>& g = p.sink->grids;
  const auto& row = grid.row;
  const int cols = grid.cols;
  Facets f{.piece = &p, .geometry = p.geometry, .pos = from, .glow = Floats()};
  Floats& pos = f.pos;
  const Color ink(who.eyes);
  const V3 iris{ink.r, ink.g, ink.b};
  const double shine = glowing(iris);
  V3 white{0.36, 0.355, 0.35};
  for (int q = 0; q < 3; q++) white[q] = lerp(white[q], 0.3 * iris[q], shine);
  const auto add = [&](int a, int b, int c, const V3& col, double k, double lit) {
    if (a == b || b == c || a == c) return;
    f.tri.insert(f.tri.end(), {a, b, c});
    for (const double x : col) f.tone.push_back(float(x * k));
    f.glow->push_back(float(lit));
  };
  for (int n = 0; n < int(eye.discs.size()); n++) {
    const HeadGrid::Disc& d = eye.discs[n];
    // the ball's grid is drawn before its iris; its corners are put where the lids have theirs (`facePlan`), on the ball and a little further in under them
    size_t at = 0;
    while (g[at] != d.at) at += 3;
    const int base = g[at - 3];
    const Vec3& C = n ? eye.centreR : eye.centreL;
    const double R = 0.97 * eye.radius;
    const List<int>& F = *std::find_if(grid.frame.begin(), grid.frame.end(), [&](const List<int>& f) { return sign(P[(row.lidU * cols + f[1]) * 3]) == sign(C.x); });
    // (all of it further back than the smooth build's: a lid of a few flat sides comes nearer the ball than a round one)
    const auto draw = [&](int v, double k) { for (int q = 0; q < 3; q++) pos[v * 3 + q] = float(lerp((q ? (q > 1 ? C.z : C.y) : C.x) * K, pos[v * 3 + q], k)); };
    draw(base, 0.925);
    for (int v = d.at; v < d.at + d.rows * (d.cols + 1); v++) draw(v, 0.93);
    const double cy = from[base * 3 + 1];
    List<int> ring;
    for (const int j : F) ring.push_back(row.lidL * cols + j);
    for (int k = int(F.size()) - 2; k > 0; k--) ring.push_back(row.lidU * cols + F[k]);
    V3 mid{0, 0, 0};
    const int many = int(ring.size());
    const bool sees = F.front() < F.back();
    for (const int v : ring) for (int q = 0; q < 3; q++) mid[q] += double(P[v * 3 + q]) / many;
    for (int k = 0; k < many; k++) {
      const int v = ring[k];
      const double x = lerp(mid[0], P[v * 3], 1.1) - C.x, y = lerp(mid[1], P[v * 3 + 1], 1.16) - C.y, z = P[v * 3 + 2] - C.z, l = R / hyp(x, y, z);
      float* to = pos.data() + size_t(base + 1 + k) * 3;
      to[0] = float((C.x + x * l) * K), to[1] = float((C.y + y * l) * K), to[2] = float((C.z + z * l) * K);
    }
    for (int k = 0; k < many; k++) {
      const int a = base + 1 + k, b = base + 1 + ((k + 1) % many);
      const bool up = (double(pos[a * 3 + 1]) + pos[b * 3 + 1]) / 2 > cy;
      const double tint = (up ? 0.45 : 0.85) * (0.9 + 0.2 * chance(k, n, 3, 1));
      if (sees) add(base, a, b, white, tint, 0);
      else add(base, b, a, white, tint, 0);
    }
    // the iris: six sides within, twelve without; the middle is small, and the upper half in the shade of the lid
    const int inner = d.at + d.cols + 1, outer = inner + d.cols + 1;
    for (int v = inner; v < outer; v++) for (int q = 0; q < 3; q++) pos[v * 3 + q] = float(lerp(pos[d.at * 3 + q], pos[v * 3 + q], lerp(0.76, 0.98, shine)));
    // (far off, six in all)
    if (plain) for (int j = 0; j < d.cols; j += 2) add(d.at, outer + j, outer + j + 2, iris, 0.6, 0.4 * shine);
    else for (int j = 0; j < d.cols; j += 2) {
      const bool down = from[(outer + j + 1) * 3 + 1] < cy;
      const double k = (down ? 1.2 : 0.62) * (0.88 + 0.24 * chance(j, n, 5, 2)), lit = shine * (down ? 0.8 : 0.34);
      add(d.at, inner + j, inner + j + 2, iris, 0.035, 0);
      add(inner + j, outer + j + 1, inner + j + 2, iris, 1.15 * k, lit);
      add(inner + j, outer + j, outer + j + 1, iris, 0.62 * k, 0.45 * lit);
      add(inner + j + 2, outer + j + 1, outer + j + 2, iris, 0.72 * k, 0.45 * lit);
    }
  }
  return f;
}

/** And from here on what was drawn as it is to be: this and its place in `Sink::planes`. */
constexpr int PLANE = 8;
/** What of the face is how fine, and the lines of it that hold. */
void facePlan(const HeadGrid& g, double K, const List<uint32_t>& ix, Floats& size, Floats& give, List<int>& region, List<uint8_t>& apart) {
  const int rows = g.rows, cols = g.cols, vc = cols + 1;
  const auto& row = g.row;
  const Floats &X = g.X, &Y = g.Y;
  const double U = g.U, xc = g.eye.xc, ye = g.eye.ye, w = g.eye.w, mouthY = Y[row.lineM * cols + (cols >> 1)];
  for (int i = 0; i < rows; i++)
    for (int j = 0; j < vc; j++) {
      const int v = g.base + i * vc + j, o = i * cols + (j % cols);
      const double a = abs(double(g.ang[j % cols])), x = abs(double(X[o])), y = Y[o], front = 1 - smoothstep(70, 110, a);
      const double eye = hyp((x - xc) / 1.25, y - ye), mouth = hyp(x / 1.3, y - mouthY), nose = hyp(x, (y - Y[row.tip * cols + (cols >> 1)]) / 1.6);
      const double near = min(eye - 0.012, mouth - 0.012, nose - 0.008);
      const double s = lerp(0.03, lerp(0.0085, 0.021, saturate(near / 0.035)), front);
      // (in the mouth there is the dark, and two rows of teeth)
      const bool inside = i > row.lineL && i < row.lineU;
      size[v] = float((inside ? 0.022 : s) * U * K);
      give[v] = float((inside ? 0.12 : 0.075) * size[v]);
      // (closed lips touch: as one corner they would stay sewn together when the mouth opens)
      if (i > row.lineM && a < 90 && abs(double(X[row.lineM * cols + (j % cols)])) < g.mouth.w) apart[v] = 1;
    }
  for (size_t t = 0; t < region.size(); t++) {
    const int at = int(ix[t * 3]) - g.base, i = std::min({at / vc, (int(ix[t * 3 + 1]) - g.base) / vc, (int(ix[t * 3 + 2]) - g.base) / vc});
    if (at < 0 || i >= rows) continue;
    const int j = (at % vc) % cols, o = i * cols + j;
    const double wide = abs(double(X[row.lidU * cols + j])), ang = abs(double(g.ang[j]));
    if (i >= row.lidL && i < row.lidU && ang < 90 && abs(wide - xc) < 1.06 * w) region[t] = EYE;
    if (ang > 90 || abs(double(X[o])) > g.mouth.w * 1.02) continue;
    if (i >= row.lipB && i < row.lineL) region[t] = LIP_LOW;
    else if (i >= row.lineU && i < row.lipT) region[t] = LIP_UP;
    else if (i >= row.lineL && i < row.lineU) region[t] = (i >= row.gumL && i < row.bitL) || (i >= row.bitU && i < row.gumU) ? TEETH : MOUTH;
  }
}
/** The lids keep the shape of an eye: a corner of theirs at every column that frames one. */
void lids(const HeadGrid& g, List<uint8_t>& pin) {
  for (const List<int>& f : g.frame) for (const int j : f) for (const int i : {g.row.lidL, g.row.lidU}) pin[g.base + i * (g.cols + 1) + j] = 1;
}

/** What is fine enough as it is. */
constexpr const char* WHOLE[] = {"body_", "hair_", "beard_", "ears_"};

/** A piece made ready to be cut: what of it is the same however big its triangles are to be. */
struct Ready {
  const GamePiece* p;
  Dense dense;
  bool cloth = false, drawn = false;
  List<Way> ways;
  /** By corner: how broad what it is of is, across its narrow way. */
  Floats broad;
  /** By corner: how long an edge is to be, before it is known what lies over it; and what of a face says that for itself, and how far the surface may come away there. */
  Doubles size;
  Floats own, give;
  Floats runs;
  Fn<double(int, int, int)> falls;
  List<uint8_t> pin, apart, even;
  /** By corner: what was drawn as it is to be. */
  List<int> plane;
  /** The triangles that are cut, and of each the region and the piece it is of. */
  List<int> idx, region, piece;
  Doubles sums;
  Opt<Cutter> cutter;
  /** What rays have found, by corner, or -1: the cloth of another garment close over it; whether cloth that hangs is over it, or any, near; and by corner and cloth whether it stands out of that. */
  List<int> hung;
  List<int8_t> swings, near;
  Flat<bool> poked;
  /** And what follows from what covers it, for as long as that is the same (`turn`): by corner whether it lies under another surface and which garment's cloth that is, what is seen of it, and how fine it is. */
  int turn = -1;
  List<uint8_t> below, seen;
  List<uint16_t> clad;
  Floats edge, off;
  Opt<Sides> sides;
};

}  // namespace

struct Cuttings::Own {
  const double K;
  Opt<FacetFace> who;
  const bool thing;
  /** (each stays where it is: what cuts it goes by where its lists are) */
  std::deque<Ready> of;
  List<CoverMesh> meshes;
  Opt<Field> field;
  /** Pieces that are thin enough to be left out some time: how narrow each is, or how big (`Sink::small`). */
  struct Thin { int id; double narrow; bool brow, stroke; };
  List<Thin> thin;
  List<std::pair<int, double>> small;
  game::PieceSet bands;
  /** By piece: whether it is no more than a button. */
  List<uint8_t> dots;
  V3 skin{1, 1, 1}, lip = skin;
  /** By piece: whether any of it hangs free of the body. */
  List<uint8_t> free;
  bool skirts = false;
  Opt<game::Covers> covers;
  Opt<game::Lying> lying;
  /** What hangs free, by itself: far fewer cells to go through, and bigger. */
  List<CoverMesh> swinging;
  std::deque<List<uint32_t>> swung;
  Opt<Field> hanging;
  /** What was cut last: how much bigger the triangles are than close to, and of each piece those that are seen. */
  struct Seen { Facets f; List<int> regions; Doubles sums; };
  double coarse = 1;
  List<Seen> last;

  Own(const List<const GamePiece*>& pieces, double K, const FacetFace* face, bool thing);
  int cut(const Doubles& steps, double smallest);
  void paint(const FacetFace& face);
  void look(int i);
  List<Facets> done();
  const std::array<double, 4>& edges(const GamePiece& p) const { return thing ? THING : startsWith(p.key, "beard") ? BEARD : like(p.material->kind).edge; }
  const HeadGrid* face(const GamePiece& p) const { return who && p.key == "body_head" ? who->grid.get() : nullptr; }
  bool under(int i, int v, double near = 0);
  int overhung(int i, int v);
  bool pokes(int i, int v, int by);
};

Cuttings::Own::Own(const List<const GamePiece*>& pieces, double K, const FacetFace* face, bool thing) : K(K), who(face ? Opt<FacetFace>(*face) : std::nullopt), thing(thing) {
  // (nails are smaller than the triangles of a finger)
  for (const GamePiece* p : pieces) if (!p->ink && p->key != "body_nail" && !p->geometry->index.empty()) of.emplace_back().p = p;
  for (Ready& r : of) {
    const GamePiece* const p = r.p;
    const Stuff& stuff = like(p->material->kind);
    const bool whole = p->material->transparent || std::any_of(std::begin(WHOLE), std::end(WHOLE), [&](const char* k) { return startsWith(p->key, k); });
    r.cloth = !thing && !whole && (&stuff == &CLOTH || &stuff == &LEATHER);
    // (brows and lashes lie on the skin, which stays as it is under them)
    r.drawn = p->key == "body_brow" || p->key == "body_lash";
    r.ways = grids(*p);
    // (a blade is drawn in as few corners as its form needs, and is to be a row of triangles: metal and what is carried are divided first, as cloth is)
    if (!r.cloth && (whole || !p->geometry->morphs.empty())) {
      r.dense = {p->geometry, {}, {}, {}};
      continue;
    }
    const double most = thing ? carried(broadness(*p) / K) : stuff.edge[AtBody];
    Doubles each(p->geometry->count(), 0.5 * most * K);
    for (size_t k = 0; k < p->sink->planes.size(); k += 2) std::fill_n(each.begin() + int(p->sink->planes[k]), 3, INFINITY);
    for (const Way& w : r.ways) std::fill(each.begin() + w.base, each.begin() + w.base + w.n, 0.5 * (r.cloth ? min(most, sash(w.narrow / K)) : min(min(thing ? carried(w.narrow / K) : 1, most), max(0.026, (2.6 * w.narrow) / K))) * K);
    r.dense = split(p->geometry, std::move(each));
  }
  // what is a thing of its own: every grid, with how broad it is across its narrow way
  int pieceId = 1;
  List<Str> kins;
  for (Ready& r : of) {
    const GamePiece* const p = r.p;
    const Geometry& geo = *r.dense.geometry;
    const List<int>& made = r.dense.from;
    const int nv = geo.count();
    r.broad.assign(nv, 1.0f);
    List<int> piece(nv, pieceId++);
    const List<int>& g = p->sink->grids;
    for (const auto& [base, n, narrow, most, down] : r.ways) {
      const int id = pieceId++;
      std::fill(piece.begin() + base, piece.begin() + base + n, id), std::fill(r.broad.begin() + base, r.broad.begin() + base + n, float(narrow));
      dots.resize(id + 1), dots[id] = most < 0.03 * K;
      if (!down) bands.insert(id);
      // (a ring in an ear is thin, and hangs)
      if (!startsWith(p->key, "ears_")) thin.push_back({id, narrow, p->key == "body_brow", p->drawn});
    }
    const Doubles& sizes = p->sink->small;
    for (size_t k = 0; k < sizes.size(); k += 2) small.emplace_back(piece[g[size_t(sizes[k]) * 3]], sizes[k + 1]);
    List<uint8_t> loose(nv);
    for (size_t k = 0; k < p->sink->loose.size(); k += 2) std::fill(loose.begin() + p->sink->loose[k], loose.begin() + p->sink->loose[k + 1], 1);
    for (size_t k = 0, at = nv - made.size(); k < made.size(); k++, at++) piece[at] = piece[made[k]], r.broad[at] = r.broad[made[k]], loose[at] = loose[made[k]];
    if (std::find(loose.begin(), loose.end(), 1) != loose.end()) skirts = true;
    const Str slot = p->key.substr(0, p->key.find('_'));
    if (!includes(kins, slot)) kins.push_back(slot);
    const int kin = int(std::find(kins.begin(), kins.end(), slot) - kins.begin());
    free.resize(pieceId), dots.resize(pieceId);
    for (int v = 0; v < nv; v++) if (loose[v]) free[piece[v]] = 1;
    meshes.push_back({.pos = &geo.position, .nor = &geo.normal, .idx = &geo.index, .piece = std::move(piece), .solid = !p->material->transparent, .loose = std::move(loose), .si = &geo.skinIndex, .sw = &geo.skinWeight, .kin = kin});
  }
  if (who) paint(*who);
  field.emplace(meshes, 0.0225 * K);
  covers.emplace(*field, meshes, 0.03 * K, V2{0.01 * K, 0.035 * K}, 0.06 * K);
  lying.emplace(*field, meshes, 0.006 * K);
  if (skirts) {
    for (const CoverMesh& m : meshes) {
      List<uint32_t>& some = swung.emplace_back();
      const List<uint32_t>& ix = *m.idx;
      if (std::find(m.loose.begin(), m.loose.end(), 1) != m.loose.end()) for (size_t t = 0; t < ix.size(); t += 3) if (m.loose[ix[t]] || m.loose[ix[t + 1]] || m.loose[ix[t + 2]]) some.insert(some.end(), ix.begin() + t, ix.begin() + t + 3);
      swinging.push_back({.pos = m.pos, .nor = m.nor, .idx = &some, .piece = m.piece, .solid = m.solid});
    }
    hanging.emplace(swinging, 0.05 * K);
  }

  for (int i = 0; i < int(of.size()); i++) {
    Ready& r = of[i];
    const GamePiece& p = *r.p;
    if (p.key == "body_eye" && who) continue;
    const CoverMesh& m = meshes[i];
    const Geometry& geo = *r.dense.geometry;
    const Floats& pos = geo.position;
    const List<uint32_t>& ix = geo.index;
    const int nv = geo.count(), corners = int(ix.size());
    const std::array<double, 4>& edge = edges(p);
    const HeadGrid* const face = this->face(p);
    r.runs = running(p, nv, r.dense.from);
    if (r.cloth) r.falls = falling(p, nv, r.dense);
    const double whole = thing ? broadness(p) / K : 0;
    r.hung.assign(nv, -1), r.swings.assign(nv, -1);
    if (p.key == "body_skin") r.near.assign(nv, -1);
    r.size.resize(nv);
    Noise noise{0.09, double(i)};
    for (int v = 0; v < nv; v++) {
      double s = 0;
      // (skin that goes with the head and is no part of a face or an ear is the neck's)
      for (int k = 0; k < 4; k++) {
        const At at = AT()[geo.skinIndex[v * 4 + k]];
        s += geo.skinWeight[v * 4 + k] * edge[p.key == "body_skin" && at == AtHead ? AtBody : at];
      }
      s *= lerp(0.8, 1.2, (noise(pos[v * 3] / K, pos[v * 3 + 1] / K, pos[v * 3 + 2] / K) + 1) / 2);
      if (thing) s *= carried(min(r.broad[v] / K, whole)) / THING[AtBody];
      if (r.falls && m.loose[v]) s *= FOLD / CLOTH.edge[AtBody];
      r.size[v] = s;
    }
    r.pin.assign(nv, 0), r.apart.assign(nv, 0);
    List<int> region(corners / 3);
    const Doubles& planes = p.sink->planes;
    if (!planes.empty()) {
      r.plane.resize(nv);
      for (size_t k = 0; k < planes.size(); k += 2) for (int v = int(planes[k]); v < planes[k] + 3; v++) r.plane[v] = PLANE + int(k), r.pin[v] = 1;
      for (size_t t = 0; t < region.size(); t++) region[t] = r.plane[ix[t * 3]];
    }
    if (face) r.own.assign(nv, 0), r.give.assign(nv, 0), facePlan(*face, K, ix, r.own, r.give, region, r.apart);
    // the painted shade, over the surface each corner stands for
    const Floats* const col = p.material->vertexColors && !geo.color.empty() ? &geo.color : nullptr;
    r.sums.assign(size_t(nv) * 2, 0);
    for (int t = 0; t < corners; t += 3) {
      const int a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const double ux = double(pos[b]) - pos[a], uy = double(pos[b + 1]) - pos[a + 1], uz = double(pos[b + 2]) - pos[a + 2], vx = double(pos[c]) - pos[a], vy = double(pos[c + 1]) - pos[a + 1], vz = double(pos[c + 2]) - pos[a + 2];
      const double area = hyp(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-12;
      for (const int v : {a, b, c}) r.sums[(v / 3) * 2] += area * (col ? (double((*col)[v]) + (*col)[v + 1] + (*col)[v + 2]) / 3 : 1), r.sums[(v / 3) * 2 + 1] += area;
    }
    // (one side of a face is cut as the other is in a mirror; behind an eye there is nothing to see)
    const int half = face ? face->cols >> 1 : 0, vc = face ? face->cols + 1 : 1;
    const auto side = [&](int v) { return (v - face->base) % vc >= half; };
    for (int t = 0; t < corners; t += 3) {
      const int a = ix[t], b = ix[t + 1], c = ix[t + 2];
      if (face && !(region[t / 3] != EYE && side(a) && side(b) && side(c))) continue;
      r.idx.insert(r.idx.end(), {a, b, c}), r.region.push_back(region[t / 3]), r.piece.push_back(m.piece[a]);
    }
    if (r.cloth) { r.even.resize(nv); for (int v = 0; v < nv; v++) r.even[v] = r.broad[v] < 0.035 * K ? 0 : 1; }
    if (!r.drawn) r.cutter.emplace(Whole{.pos = pos, .idx = r.idx, .nor = geo.normal, .region = r.region, .sums = r.sums, .parts = 2, .hangs = m.loose, .si = geo.skinIndex, .sw = geo.skinWeight, .apart = r.apart, .even = r.even, .runs = r.runs});
  }
}

void Cuttings::Own::paint(const FacetFace& face) {
  who = face;
  const Color s(face.skin), m(face.mouth);
  skin = {s.r, s.g, s.b}, lip = {m.r, m.g, m.b};
}

/** Whether cloth that hangs free of the body is over a corner, within a hand's length and a half; or any cloth, so near. */
bool Cuttings::Own::under(int i, int v, double near) {
  const CoverMesh& m = meshes[i];
  bool found = false;
  const float *p = m.pos->data() + size_t(v) * 3, *n = m.nor->data() + size_t(v) * 3;
  if (near == 0 && !hanging) return false;
  (near != 0 ? *field : *hanging).cast(p[0], p[1], p[2], n[0], n[1], n[2], (near != 0 ? near : 0.28) * K, m.piece[v], [&](int, double, bool behind, int, double, double) { return found = behind; });
  return found;
}
/** The cloth of another garment that lies close over a corner of cloth that hangs, and goes where that goes: an apron on a skirt. Its mesh and one more, or 0. */
int Cuttings::Own::overhung(int i, int v) {
  const CoverMesh& m = meshes[i];
  int found = 0;
  const float *p = m.pos->data() + size_t(v) * 3, *n = m.nor->data() + size_t(v) * 3;
  field->cast(p[0], p[1], p[2], n[0], n[1], n[2], 0.025 * K, [&](int piece) { return piece == m.piece[v] || !free[piece]; }, [&](int, double, bool behind, int tri, double, double) {
    const int c = field->tri[tri];
    if (behind && field->free[tri / 4] && meshes[c].kin != m.kin && game::apart(m, v, meshes[c], field->tri[tri + 1]) < 0.4) found = c + 1;
    return found > 0;
  });
  return found;
}
/** Whether a corner stands out of that cloth, and by less than a finger's breadth. */
bool Cuttings::Own::pokes(int i, int v, int by) {
  const CoverMesh& m = meshes[i];
  const float *p = m.pos->data() + size_t(v) * 3, *n = m.nor->data() + size_t(v) * 3;
  const auto at = [&](int q) { return p[q] - 0.008 * K * n[q]; };
  bool found = false;
  field->cast(at(0), at(1), at(2), n[0], n[1], n[2], 0.01 * K, m.piece[v], [&](int, double, bool behind, int tri, double, double) { return found = behind && field->tri[tri] == by - 1; });
  return found;
}

/** What follows for a mesh from what covers it. */
void Cuttings::Own::look(int i) {
  Ready& r = of[i];
  if (r.turn == covers->turn(i)) return;
  r.turn = covers->turn(i);
  const game::CoverResult& covered = covers->result();
  const GamePiece& p = *r.p;
  const CoverMesh& m = meshes[i];
  const Geometry& geo = *r.dense.geometry;
  const Floats &pos = geo.position, &broad = r.broad;
  const List<uint32_t>& ix = geo.index;
  const int nv = geo.count(), corners = int(ix.size());
  const List<uint8_t>& hid = covered.hidden[i];
  List<uint8_t> &below = r.below, &seen = r.seen;
  List<uint16_t>& clad = r.clad;
  seen.assign(nv, 0);
  for (int t = 0; t < corners; t += 3) if (!hid[t / 3]) seen[ix[t]] = seen[ix[t + 1]] = seen[ix[t + 2]] = 1;
  // what lies under another surface, close; and of that, what is under the cloth of another garment, and which. There an isle of corners that found none over them goes with those round it: one or two, or as many as come through that cloth
  below.assign(nv, 0), clad.assign(nv, 0);
  for (int v = 0; v < nv; v++) {
    if (m.loose[v] && r.hung[v] < 0) r.hung[v] = overhung(i, v);
    const int by = covered.by[i][v], hangs = m.loose[v] ? r.hung[v] : 0;
    const bool close = covered.layers[i][v] && covered.gap[i][v] < 0.025 * K && !of[by].drawn;
    // (the neck goes in under the skull, which stays: or there is a gap at the back of a bald head)
    if (hangs || (close && !(p.key == "body_head" && of[by].p->key == "body_skin"))) below[v] = 1;
    clad[v] = uint16_t(hangs ? hangs : close && !m.loose[v] && meshes[by].kin != m.kin && of[by].cloth ? by + 1 : 0);
  }
  const auto poke = [&](int v, int by) {
    const auto [is, fresh] = r.poked.put(int64_t(v) * 65536 + by, false);
    if (fresh) is = pokes(i, v, by);
    return bool(is);
  };
  for (const Isle& isle : isles(ix, pos, below, clad, 0.1 * K))
    if (isle.of.size() < 3 || std::all_of(isle.of.begin(), isle.of.end(), [&](int v) { return poke(v, isle.by); })) for (const int v : isle.of) below[v] = 1, clad[v] = uint16_t(isle.by);
  // (of two that touch, the lower comes through the upper once both are cut: well inside the edge of what covers it, it goes, further in where the two swing, and a button goes whole)
  List<std::array<int, 2>> small(dots.size());
  Floats strip(nv);
  for (int v = 0; v < nv; v++) {
    if (dots[m.piece[v]]) { auto& n = small[m.piece[v]]; n[0] += clad[v] ? 1 : 0, n[1]++; }
    strip[v] = float(below[v] ? (m.loose[v] ? 0.05 : 0.02) * K : 0);
  }
  List<uint8_t> gone(nv), deep(nv);
  if (std::any_of(clad.begin(), clad.end(), [](uint16_t c) { return c != 0; })) {
    if (!r.sides) r.sides.emplace(ix, nv);
    deep = inside(ix, pos, strip, *r.sides);
  }
  for (int v = 0; v < nv; v++) { const auto& n = small[m.piece[v]]; gone[v] = n[1] ? n[0] > 0.5 * n[1] : clad[v] && deep[v]; }
  // (and with a strip its back, which lies on its own garment)
  const auto along = [&](int v, int w) { if (gone[v] == 1 && !clad[w] && below[w] && deep[w]) gone[w] = 2; };
  for (int t = 0; t < corners; t++) { const int v = ix[t], w = ix[t % 3 < 2 ? t + 1 : t - 2]; along(v, w), along(w, v); }
  for (int v = 0; v < nv; v++) if (gone[v]) seen[v] = 0;
  // (skin in the crease of an arm, half of it further from its sleeve than what is covered lies: shards of it came through. Through a hole in the cloth all of it sees out)
  if (p.key == "body_skin") {
    List<uint8_t> shut(nv);
    List<uint16_t> shutBy(nv);
    for (int v = 0; v < nv; v++) shut[v] = uint8_t(1 - seen[v]), shutBy[v] = uint16_t(1 - seen[v]);
    const auto near = [&](int v) { if (r.near[v] < 0) r.near[v] = under(i, v, 0.12); return r.near[v] == 1; };
    for (const Isle& isle : isles(ix, pos, shut, shutBy, 0.05 * K))
      if (2 * std::count_if(isle.of.begin(), isle.of.end(), near) >= std::ptrdiff_t(isle.of.size())) for (const int v : isle.of) seen[v] = 0;
  }
  if (!r.plane.empty()) for (int v = 0; v < nv; v++) if (r.plane[v]) seen[v] = 1;
  if (r.drawn) std::fill(seen.begin(), seen.end(), 1);
  Floats &size = r.edge, &give = r.off;
  size.resize(nv), give.resize(nv);
  for (int v = 0; v < nv; v++) {
    const double b = broad[v] / K;
    double s = r.size[v];
    // (the legs in a skirt are seen when it swings: they are there, and no finer than that asks for)
    if (skirts && !m.loose[v] && !covered.layers[i][v]) {
      if (r.swings[v] < 0) r.swings[v] = under(i, v);
      if (r.swings[v]) s *= 1.7;
    }
    size[v] = float(min(min(s, max(0.026, 2.6 * b)), r.cloth ? sash(b) : 1) * K);
    // (cloth in folds may lie off them by more, or every edge would lie along one)
    give[v] = float(min((s < 0.03 ? 0.12 : r.falls && m.loose[v] ? 0.15 : 0.09) * size[v], max(0.0022, 0.17 * b) * K));
  }
}

int Cuttings::Own::cut(const Doubles& steps, double smallest) {
  coarse = 1;
  for (const double k : steps) coarse *= k;
  const int N = int(of.size());
  // a line drawn on something, and what is no bigger than a grain of rice
  game::PieceSet lines;
  for (const Thin& t : thin) if (t.narrow < (coarse > 1 && !t.brow ? 0.0105 * coarse : 0.007) * K) lines.insert(t.id);
  for (const auto& [id, size] : small) if (size < smallest) lines.insert(id);
  game::PieceSet fine = lying->of(lines);
  for (const Thin& t : thin) if (t.stroke && t.narrow < (coarse > 1 && !t.brow ? 0.0105 * coarse : 0.007) * K) fine.insert(t.id);
  covers->without(fine);
  List<uint8_t> out(free.size());
  for (const int id : fine) out[id] = 1;

  last.clear();
  int many = 0;
  for (int i = 0; i < N; i++) {
    Ready& r = of[i];
    const GamePiece& p = *r.p;
    if (r.idx.empty() && p.key == "body_eye" && who) {
      last.push_back({.f = eyes(p, *who, K, coarse > PLAIN)});
      many += int(last.back().f.tri.size() / 3);
      continue;
    }
    const Geometry& geo = *r.dense.geometry;
    const Floats& pos = geo.position;
    const int nv = geo.count();
    const Stuff& stuff = like(p.material->kind);
    look(i);
    const HeadGrid* const face = this->face(p);
    Floats size = r.edge, give = r.off, slim(nv);
    for (int v = 0; v < nv; v++) {
      slim[v] = float(clamp((1.4 * (r.broad[v] / K) * K) / (size[v] * coarse), 0.03, 0.22));
      if (face && r.own[v] != 0) size[v] = r.own[v], give[v] = r.give[v];
    }
    List<uint8_t> seen = r.seen;
    const List<int>& plane = r.plane;
    List<uint8_t> pin = r.pin;
    if (face && coarse <= PLAIN) lids(*face, pin);
    List<uint8_t> left(r.region.size());
    if (!fine.empty()) for (size_t t = 0; t < left.size(); t++) left[t] = out[r.piece[t]];
    Pieces done;
    if (r.cutter) done = r.cutter->to({.out = left, .size = size, .give = give, .slim = slim, .pin = pin, .seen = seen, .steps = steps, .all = face != nullptr});
    else {
      done.pos = pos, done.sums = r.sums, done.seen = std::move(seen);
      for (size_t t = 0; t < left.size(); t++) if (!left[t]) done.tri.insert(done.tri.end(), {r.idx[t * 3], r.idx[t * 3 + 1], r.idx[t * 3 + 2]}), done.region.push_back(r.region[t]);
    }
    Doubles& sums = done.sums;
    seen = std::move(done.seen);

    if (face) {
      const int vc = face->cols + 1;
      const auto over = [&](int v) { const int j = (v - face->base) % vc; return v - j + (face->cols - j); };
      // (one with all its corners on the middle line stands on edge there, a fin before its own likeness)
      const auto line = [&](int v) { return over(v) == v || (v - face->base) % vc == face->cols; };
      const Pieces all = done;
      done.tri.clear(), done.region.clear();
      for (size_t t = 0; t < all.tri.size(); t += 3) if (!line(all.tri[t]) || !line(all.tri[t + 1]) || !line(all.tri[t + 2])) done.tri.insert(done.tri.end(), {all.tri[t], all.tri[t + 1], all.tri[t + 2]}), done.region.push_back(all.region[t / 3]);
      // (their sums were for a half: the middle line has only one side's, which is as much on either)
      for (size_t t = 0, n = done.tri.size(); t < n; t += 3) {
        const int a = done.tri[t], b = done.tri[t + 1], c = done.tri[t + 2], A = over(a), B = over(b), C = over(c);
        for (const auto& [v, w] : {std::pair{a, A}, std::pair{b, B}, std::pair{c, C}}) sums[w * 2] = sums[v * 2], sums[w * 2 + 1] = sums[v * 2 + 1], seen[w] = std::max(seen[v], seen[w]);
        done.tri.insert(done.tri.end(), {A, C, B}), done.region.push_back(int(done.region[t / 3]));
      }
    }

    // what nobody sees goes; what is left stands out by half of what flat sides cut off a round form
    Facets f{.piece = &p, .geometry = r.dense.geometry, .pos = std::move(done.pos), .paint = plane.empty() ? stuff.paint : 1};
    List<int>& tri = f.tri;
    List<int> regions;
    for (size_t t = 0; t < done.tri.size(); t += 3) if (seen[done.tri[t]] || seen[done.tri[t + 1]] || seen[done.tri[t + 2]]) tri.insert(tri.end(), {done.tri[t], done.tri[t + 1], done.tri[t + 2]}), regions.push_back(done.region[t / 3]);
    if (!plane.empty()) for (const int r : regions) f.planes.push_back(r >= PLANE);
    many += int(tri.size() / 3);
    last.push_back({std::move(f), std::move(regions), std::move(sums)});
  }
  return many;
}

List<Facets> Cuttings::Own::done() {
  const int N = int(of.size());
  const game::CoverResult& covered = covers->result();
  List<Facets> out;
  for (int i = 0; i < N; i++) {
    Ready& r = of[i];
    const GamePiece& p = *r.p;
    auto& [f, regions, sums] = last[i];
    const List<uint8_t>& below = r.below;
    const List<uint16_t>& clad = r.clad;
    if (f.glow) {
      out.push_back(std::move(f));
      continue;
    }
    const CoverMesh& m = meshes[i];
    const Geometry& geo = *r.dense.geometry;
    const Material& mat = *p.material;
    const Floats &pos = geo.position, &nor = geo.normal, &broad = r.broad;
    const int nv = geo.count();
    const Stuff& stuff = like(mat.kind);
    const HeadGrid* const face = this->face(p);
    const List<int>&tri = f.tri, &plane = r.plane;
    const Doubles& planes = p.sink->planes;
    const auto& falls = r.falls;
    Doubles swell(nv), count(nv);
    for (size_t t = 0; t < tri.size(); t += 3)
      for (int k = 0; k < 3; k++) {
        const int v = tri[t + k];
        for (const int w : {tri[t + (k + 1) % 3], tri[t + (k + 2) % 3]}) {
          swell[v] += (double(pos[v * 3]) - pos[w * 3]) * nor[v * 3] + (double(pos[v * 3 + 1]) - pos[w * 3 + 1]) * nor[v * 3 + 1] + (double(pos[v * 3 + 2]) - pos[w * 3 + 2]) * nor[v * 3 + 2];
          count[v]++;
        }
      }
    const double rough = stuff.crumple * calm(p) * K;
    Noise noise{0.05, 7};
    // (a thing is stiff and thin, and what lies on it does not move: a millimetre will do. Further off by more, for the sides are longer; the most for bare skin, which is of another colour: cloth that went in so far would come away from the next at its hem)
    const double tuck = (thing ? 0.0015 : 0.008) * K * (p.key == "body_skin" ? min(coarse, 2.2) : sqrt(coarse));
    for (int v = 0; v < nv; v++) {
      if (count[v] == 0 || (!plane.empty() && plane[v])) continue;
      const double b = broad[v];
      double d = face ? 0 : clamp((0.55 * swell[v]) / count[v] / 4, -0.004 * K, 0.009 * K);
      // (what goes in under another surface goes in steeply: two that part at a glance would cross in shreds)
      if (below[v]) d = min(d, 0) - min(tuck, (clad[v] ? 0.3 : 0.15) * b);
      else if (rough != 0) d += min(rough, 0.06 * b) * noise(pos[v * 3] / K, pos[v * 3 + 1] / K, pos[v * 3 + 2] / K);
      // (cloth that hangs on cloth that hangs: the two swing, and no two flat sides of theirs swing quite alike. A hem's band goes with its skirt)
      const int on = covered.under[i].tri[size_t(v) * TOUCH];
      if (m.loose[v] && on >= 0 && field->free[on / 4]) d += (bands.count(m.piece[v]) ? 0.007 : 0.016) * K;
      for (int q = 0; q < 3; q++) f.pos[v * 3 + q] = float(f.pos[v * 3 + q] + nor[v * 3 + q] * d);
    }

    // one tone to a triangle
    const double light = stuff.tone[0] / sqrt(coarse), warm = stuff.tone[1] / sqrt(coarse);
    const DataTexture* const paint = p.sink->uniqueUV && mat.map && !mat.map->data.empty() ? mat.map.get() : nullptr;
    f.tone.resize(tri.size());
    const bool woven = &stuff == &CLOTH || &stuff == &LEATHER;
    // (of hair most of the chance is a lock's own, for it to be seen as one from its root to its tip)
    std::unordered_map<int, double> locks;
    if (p.key.rfind("hair", 0) == 0)
      for (const Way& w : r.ways)
        if (w.most > 2 * w.narrow) { const double own = chance(double(locks.size()), 1, 0, 5) - 0.5; locks[m.piece[w.base]] = own; }
    // (eyes that glow light the lids)
    V3 iris{0, 0, 0};
    if (face) { const Color ink(who->eyes); iris = {ink.r, ink.g, ink.b}; }
    const double halo = face ? 0.26 * glowing(iris) : 0;
    for (size_t t = 0; t < tri.size(); t += 3) {
      const int a = tri[t], b = tri[t + 1], c = tri[t + 2];
      const auto mid = [&](int q) { return (double(pos[a * 3 + q]) + pos[b * 3 + q] + pos[c * 3 + q]) / K; };
      const double x = mid(0), y = mid(1), z = mid(2);
      const auto lock = locks.empty() ? locks.end() : locks.find(m.piece[a]);
      const double u = light * (lock == locks.end() ? chance(x, y, z, i) - 0.5 : 1.2 * lock->second + 0.35 * (chance(x, y, z, i) - 0.5)), l = (1 + u) / (1 - u);
      double dim = 0;
      for (const int v : {a, b, c}) dim += sums[v * 2] / either(sums[v * 2 + 1], 1) / 3;
      const double by = l * (falls ? falls(a, b, c) : 1);
      // (a side of a blade has something of what is round it: a bright one of the ground in the sun, a dark one of the sky)
      const double own = regions[t / 3] >= PLANE ? planes[regions[t / 3] - PLANE + 1] : 0, w = own != 0 ? lerp(-0.08, 0.12, smoothstep(0.3, 0.8, own)) : warm * (2 * chance(x, y, z, i + 0.5) - 1), s = own != 0 ? own * ROOM : (1 - (1 - dim) * 0.6) * ROOM * (woven ? soft(by) : by);
      f.tone[t] = float(s * (1 + w)), f.tone[t + 1] = float(s), f.tone[t + 2] = float(s * (1 - 1.3 * w));
      if (!paint) continue;
      V3 got = sample(*paint, geo.uv, a, b, c);
      const int part = regions[t / 3];
      // (the lips are the skin's own colour, deeper, with some of the mouth's in it; inside the lids and the mouth it is dark)
      if (part && who) for (int q = 0; q < 3; q++) got[q] = part == TEETH ? 0.8 * got[q] : part == MOUTH ? 0.35 * got[q] : lerp(skin[q] * (part == LIP_UP ? 0.42 : 0.56), lip[q], 0.3);
      for (int q = 0; q < 3; q++) f.tone[t + q] = float(f.tone[t + q] * got[q]);
      if (halo != 0 && !part) {
        const auto off = [&](const Vec3& C) { return hyp(x / 3 - C.x, y / 3 - C.y, z / 3 - C.z - face->eye.radius); };
        const double k = halo * saturate(1 - min(off(face->eye.centreL), off(face->eye.centreR)) / 0.024);
        for (int q = 0; q < 3; q++) f.tone[t + q] = float(lerp(f.tone[t + q], iris[q], k));
      }
    }
    out.push_back(std::move(f));
  }

  // layers that lay millimetres apart are each cut for themselves now: whatever lies on another is lifted clear of it
  // (an eye lies in its socket, and stays there)
  List<Floats> facing(N);
  List<List<uint32_t>> tris(N);
  List<CoverMesh> kept = meshes;
  for (int i = 0; i < N; i++) {
    facing[i] = outward(out[i].pos, out[i].tri, *meshes[i].nor);
    if (!out[i].glow) tris[i].assign(out[i].tri.begin(), out[i].tri.end());
    kept[i].pos = &out[i].pos, kept[i].nor = &facing[i], kept[i].idx = &tris[i];
  }
  // (which of two is the upper is taken as most of their corners have it: a band on pleats is under them at a third of its own)
  game::Over order;
  for (const auto& [key, n] : covered.over) {
    const auto back = covered.over.find((key % PAIR) * PAIR + key / PAIR);
    if (n > 1.4 * (back == covered.over.end() ? 0 : back->second)) order[key] = n;
  }
  const List<Floats> lift = settle(kept, *field, order, 0.0225 * K, 0.002 * K, 0.02 * K);
  for (int i = 0; i < N; i++) {
    Facets& f = out[i];
    List<uint8_t> once(f.pos.size() / 3);
    // (a narrow thing by no more than a part of its own breadth: a corner of a moustache would stand up beside the nose)
    for (const int v : f.tri) {
      if (std::exchange(once[v], 1)) continue;
      for (int q = 0; q < 3; q++) f.pos[v * 3 + q] = float(f.pos[v * 3 + q] + facing[i][v * 3 + q] * min(lift[i][v], max(0.007 * K, 0.35 * of[i].broad[v])));
    }
  }
  for (int i = 0; i < N; i++) out[i].faces = waysOf(out[i], *meshes[i].nor, K, coarse);
  std::erase_if(out, [](const Facets& f) { return f.tri.empty(); });
  return out;
}

Cuttings::Cuttings(const List<const GamePiece*>& pieces, double K, const FacetFace* who, bool thing) : own(std::make_unique<Own>(pieces, K, who, thing)) {}
Cuttings::~Cuttings() = default;
void Cuttings::paint(const FacetFace& who) { own->paint(who); }
int Cuttings::cut(const Doubles& steps, double smallest) { return own->cut(steps, smallest); }
List<Facets> Cuttings::done() { return own->done(); }

List<std::pair<int, Geometry>> facetThing(const List<ThingOf>& pieces, double K) {
  List<Str> parts;
  for (const ThingOf& p : pieces) if (!includes(parts, p.part)) parts.push_back(p.part);
  List<std::pair<int, Geometry>> out;
  for (const Str& part : parts) {
    List<GamePiece> as;
    List<int> which;
    for (int i = 0; i < int(pieces.size()); i++) {
      const ThingOf& p = pieces[i];
      if (p.part != part) continue;
      as.push_back({.key = "thing_" + p.channel, .geometry = p.geometry, .material = p.material, .sink = p.sink, .ink = p.channel == "ink"});
      which.push_back(i);
    }
    List<const GamePiece*> own;
    for (const GamePiece& p : as) own.push_back(&p);
    Cuttings cuttings(own, K, nullptr, true);
    cuttings.cut();
    for (const Facets& f : cuttings.done()) out.emplace_back(which[f.piece - as.data()], facetGeometry(f));
  }
  return out;
}

Geometry facetGeometry(const Facets& f) {
  // (each is gone round from its second corner: WebGL has what is `flat` from the last, and that is to be the first)
  const Geometry& from = *f.geometry;
  const int n = int(f.tri.size());
  List<int> ix(n);
  for (int i = 0; i < n; i++) ix[i] = f.tri[i % 3 < 2 ? i + 1 : i - 2];
  const Floats& p = f.pos;
  Geometry g;
  const auto pick = [&](const auto& a, int per) {
    std::decay_t<decltype(a)> out(size_t(n) * per);
    for (int i = 0; i < n; i++) for (int k = 0; k < per; k++) out[size_t(i) * per + k] = a[size_t(ix[i]) * per + k];
    return out;
  };
  g.normal.resize(size_t(n) * 3), g.color8.resize(size_t(n) * 3), g.uv.resize(size_t(n) * 2);
  for (int t = 0; t < n; t += 3) {
    const float* const way = f.faces.data() + t;
    const double own = told(p, f.tri[t], f.tri[t + 1], f.tri[t + 2], way[0], way[1], way[2], !f.planes.empty() && f.planes[t / 3] ? 0 : f.paint);
    const float form = f.glow ? (*f.glow)[t / 3] : float(shaped(p, f.tri[t], f.tri[t + 1], f.tri[t + 2], way[0], way[1], way[2], own));
    for (int k = 0; k < 3; k++) {
      g.uv[(t + k) * 2] = form, g.uv[(t + k) * 2 + 1] = float(own);
      for (int q = 0; q < 3; q++) g.normal[(t + k) * 3 + q] = way[q], g.color8[(t + k) * 3 + q] = static_cast<uint8_t>(round(clamp(f.tone[t + q], 0, 1) * 255));
    }
  }
  g.position = pick(p, 3);
  g.skinIndex = pick(from.skinIndex, 4);
  g.skinWeight = pick(from.skinWeight, 4);
  const bool hues = std::any_of(from.morphs.begin(), from.morphs.end(), [](const Morph& m) { return !m.color.empty(); });
  for (const Morph& m : from.morphs) {
    Morph& to = g.morphs.emplace_back(Morph{m.name, pick(m.position, 3), {}, {}});
    if (!hues) continue;
    // (what a shape does to the skin's colour, as much on all of a triangle)
    to.color.resize(size_t(n) * 3);
    if (!m.color.empty()) for (int i = 0; i < n; i++) for (int q = 0; q < 3; q++) {
      const int t = i - i % 3;
      to.color[i * 3 + q] = float(((double(m.color[ix[t] * 3 + q]) + m.color[ix[t + 1] * 3 + q] + m.color[ix[t + 2] * 3 + q]) / 3) * f.tone[t + q]);
    }
  }
  g.index.resize(n);
  std::iota(g.index.begin(), g.index.end(), 0u);
  return g;
}

}  // namespace fx::facet
