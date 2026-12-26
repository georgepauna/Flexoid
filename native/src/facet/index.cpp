#include "index.h"

#include "../core/math.h"
#include "../game/hidden.h"
#include "../three/math.h"
#include "cut.h"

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
};
constexpr Stuff SKIN{{0.062, 0.02, 0.0205, 0.032}, {0.085, 0.025}, 0}, HAIR{{0.04, 0.034, 0.03, 0.03}, {0.24, 0.04}, 0.004}, LEATHER{{0.052, 0.034, 0.02, 0.036}, {0.3, 0.07}, 0.009},
  METAL{{0.045, 0.034, 0.018, 0.034}, {0.3, 0.02}, 0}, CLOTH{{0.069, 0.038, 0.022, 0.038}, {0.26, 0.07}, 0.012};
constexpr std::array<double, 4> BEARD{0.022, 0.0185, 0.022, 0.022}, THING{0.036, 0.036, 0.036, 0.036};
const Stuff& like(const Str& kind) {
  return kind == "skin" || kind == "eye" ? SKIN : kind == "hair" || kind == "fur" ? HAIR : kind == "metal" || kind == "mail" || kind == "glass" || kind == "plastic" || kind == "glow" ? METAL : kind == "leather" || kind == "rubber" ? LEATHER : CLOTH;
}

/** Smooth noise about 0, from -1 to 1, in cells `h` wide. */
double noise(double x, double y, double z, double h, double n) {
  const double X = floor(x / h), Y = floor(y / h), Z = floor(z / h), fx = x / h - X, fy = y / h - Y, fz = z / h - Z;
  double sum = 0;
  for (int i = 0; i < 8; i++) sum += (i & 1 ? fx : 1 - fx) * (i & 2 ? fy : 1 - fy) * (i & 4 ? fz : 1 - fz) * chance(X + (i & 1), Y + ((i >> 1) & 1), Z + (i >> 2), n);
  return 2 * sum - 1;
}

/** Triangles so many times bigger than close to have no room for a pupil, or for the corners of an eye. */
constexpr double PLAIN = 1.7;
/** The parts of a face that are kept apart from its skin: the two lips, the dark of the mouth, the teeth, and what is behind an eye. */
constexpr int LIP_LOW = 1, LIP_UP = 2, MOUTH = 3, TEETH = 4, EYE = 5;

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
Facets eyes(const GamePiece& p, const FacetFace& who, double K, bool plain) {
  const HeadGrid& grid = *who.grid;
  const auto& eye = grid.eye;
  const Floats &from = p.geometry->position, &P = grid.P;
  const List<int>& g = p.sink->grids;
  const auto& row = grid.row;
  const int cols = grid.cols;
  Facets f{.piece = &p, .pos = from, .glow = Floats()};
  Floats& pos = f.pos;
  const Color ink(who.eyes);
  const V3 iris{ink.r, ink.g, ink.b}, white{0.36, 0.355, 0.35};
  const double strong = max(iris[0], iris[1], iris[2]), shine = 1.6 * smoothstep(0.3, 0.9, strong) * saturate((strong - min(iris[0], iris[1], iris[2])) * 1.6);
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
    for (int v = inner; v < outer; v++) for (int q = 0; q < 3; q++) pos[v * 3 + q] = float(lerp(pos[d.at * 3 + q], pos[v * 3 + q], 0.76));
    // (far off, six in all)
    if (plain) for (int j = 0; j < d.cols; j += 2) add(d.at, outer + j, outer + j + 2, iris, 0.6, 0.45 * shine);
    else for (int j = 0; j < d.cols; j += 2) {
      const double low = from[(outer + j + 1) * 3 + 1] < cy ? 1.2 : 0.62, k = low * (0.88 + 0.24 * chance(j, n, 5, 2));
      add(d.at, inner + j, inner + j + 2, iris, 0.035, 0);
      add(inner + j, outer + j + 1, inner + j + 2, iris, 1.15 * k, shine);
      add(inner + j, outer + j, outer + j + 1, iris, 0.62 * k, 0.6 * shine);
      add(inner + j + 2, outer + j + 1, outer + j + 2, iris, 0.72 * k, 0.6 * shine);
    }
  }
  return f;
}

/** What of the face is how fine, and the lines of it that hold. */
void facePlan(const HeadGrid& g, double K, bool plain, const List<uint32_t>& ix, Floats& size, Floats& give, List<uint8_t>& pin, List<int>& region, List<uint8_t>& apart) {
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
  // the lids keep the shape of an eye: a corner of theirs at every column that frames one
  if (!plain) for (const List<int>& f : g.frame) for (const int j : f) for (const int i : {row.lidL, row.lidU}) pin[g.base + i * vc + j] = 1;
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

}  // namespace

List<Facets> facets(const List<const GamePiece*>& pieces, double K, const FacetFace* who, const FacetOptions& opts) {
  double coarse = 1;
  for (const double k : opts.steps) coarse *= k;
  // (nails are smaller than the triangles of a finger)
  List<const GamePiece*> used;
  for (const GamePiece* p : pieces) if (!p->ink && p->key != "body_nail" && !p->geometry->index.empty()) used.push_back(p);
  const HeadGrid* const head = who ? who->grid.get() : nullptr;
  const int N = int(used.size());
  // what is a thing of its own: every grid, with how broad it is across its narrow way
  int pieceId = 1;
  game::PieceSet lines;
  List<Str> kins;
  List<Floats> breadth;
  List<CoverMesh> meshes;
  for (const GamePiece* p : used) {
    const Geometry& geo = *p->geometry;
    const Floats& pos = geo.position;
    const int nv = geo.count();
    Floats& broad = breadth.emplace_back(nv, 1.0f);
    List<int> piece(nv, pieceId++);
    const List<int>& g = p->sink->grids;
    for (size_t k = 0; k < g.size(); k += 3) {
      const int id = pieceId++, base = g[k], R = g[k + 1], C = g[k + 2];
      std::fill(piece.begin() + base, piece.begin() + base + R * C, id);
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
      const double wide = across(R, C, C, 1), long_ = across(C, R, 1, C), narrow = min(wide, long_);
      std::fill(broad.begin() + base, broad.begin() + base + R * C, float(narrow));
      // (a line drawn on something, and what is no bigger than a grain of rice; a ring in an ear is thin, and hangs)
      if (!startsWith(p->key, "ears_") && narrow < (coarse > 1 && p->key != "body_brow" ? 0.0105 * coarse : 0.007) * K) lines.insert(id);
    }
    const Doubles& small = p->sink->small;
    for (size_t k = 0; k < small.size(); k += 2) if (small[k + 1] < opts.smallest) lines.insert(piece[g[size_t(small[k]) * 3]]);
    List<uint8_t> loose(nv);
    for (size_t k = 0; k < p->sink->loose.size(); k += 2) std::fill(loose.begin() + p->sink->loose[k], loose.begin() + p->sink->loose[k + 1], 1);
    const Str slot = p->key.substr(0, p->key.find('_'));
    if (!includes(kins, slot)) kins.push_back(slot);
    const int kin = int(std::find(kins.begin(), kins.end(), slot) - kins.begin());
    meshes.push_back({.pos = &pos, .nor = &geo.normal, .idx = &geo.index, .piece = std::move(piece), .solid = !p->material->transparent, .loose = std::move(loose), .si = &geo.skinIndex, .sw = &geo.skinWeight, .kin = kin});
  }
  V3 skin{1, 1, 1}, lip = skin;
  if (who) {
    const Color s(who->skin), m(who->mouth);
    skin = {s.r, s.g, s.b}, lip = {m.r, m.g, m.b};
  }
  Field field(meshes, 0.0225 * K);
  const game::PieceSet fine = lyingOn(field, meshes, lines, 0.006 * K);
  const game::CoverResult covered = findCovered(field, meshes, 0.03 * K, {0.01 * K, 0.035 * K}, fine, 0.06 * K);

  // (brows and lashes lie on the skin, which stays as it is under them)
  List<char> drawn;
  for (const GamePiece* p : used) drawn.push_back(p->key == "body_brow" || p->key == "body_lash");
  const bool skirts = std::any_of(meshes.begin(), meshes.end(), [](const CoverMesh& m) { return std::find(m.loose.begin(), m.loose.end(), 1) != m.loose.end(); });
  // whether cloth that hangs free of the body is over a corner, within a hand's length and a half
  const auto under = [&](const CoverMesh& m, int v) {
    bool found = false;
    const float *p = m.pos->data() + size_t(v) * 3, *n = m.nor->data() + size_t(v) * 3;
    field.cast(p[0], p[1], p[2], n[0], n[1], n[2], 0.28 * K, m.piece[v], [&](int, double, bool behind, int tri, double, double) { if (behind && field.free[tri / 4]) found = true; });
    return found;
  };

  List<Facets> out;
  for (int i = 0; i < N; i++) {
    const GamePiece& p = *used[i];
    if (p.key == "body_eye" && who) {
      out.push_back(eyes(p, *who, K, coarse > PLAIN));
      continue;
    }
    const CoverMesh& m = meshes[i];
    const Geometry& geo = *p.geometry;
    const Material& mat = *p.material;
    const Floats &pos = geo.position, &nor = geo.normal, &broad = breadth[i];
    const List<uint32_t>& ix = geo.index;
    const int nv = geo.count(), corners = int(ix.size());
    const Stuff& stuff = like(mat.kind);
    const std::array<double, 4>& edge = opts.thing ? THING : startsWith(p.key, "beard") ? BEARD : stuff.edge;
    const List<uint8_t>& hid = covered.hidden[i];
    Floats size(nv), give(nv), tall(nv, 1.0f), slim(nv);
    List<uint8_t> pin(nv), apart(nv), seen(nv);
    for (int t = 0; t < corners; t += 3) if (!hid[t / 3]) seen[ix[t]] = seen[ix[t + 1]] = seen[ix[t + 2]] = 1;
    const HeadGrid* const face = p.key == "body_head" ? head : nullptr;
    for (int v = 0; v < nv; v++) {
      const double x = pos[v * 3] / K, y = pos[v * 3 + 1] / K, z = pos[v * 3 + 2] / K;
      double s = 0;
      // (skin that goes with the head and is no part of a face or an ear is the neck's)
      for (int k = 0; k < 4; k++) {
        const At at = AT()[geo.skinIndex[v * 4 + k]];
        s += geo.skinWeight[v * 4 + k] * edge[p.key == "body_skin" && at == AtHead ? AtBody : at];
      }
      if (m.loose[v]) tall[v] = float(0.72);
      s *= lerp(0.8, 1.2, (noise(x, y, z, 0.09, i) + 1) / 2);
      const double b = broad[v] / K;
      // (the legs in a skirt are seen when it swings: they are there, and no finer than that asks for)
      if (skirts && !m.loose[v] && !covered.layers[i][v] && under(m, v)) s *= 1.7;
      size[v] = float(min(s, max(0.026, 2.6 * b)) * K);
      slim[v] = float(clamp((1.4 * b * K) / (size[v] * coarse), 0.03, 0.22));
      give[v] = float(min((s < 0.03 ? 0.12 : 0.09) * size[v], max(0.0022, 0.17 * b) * K));
    }
    List<int> region(corners / 3);
    if (face) facePlan(*face, K, coarse > PLAIN, ix, size, give, pin, region, apart);
    if (drawn[i]) std::fill(seen.begin(), seen.end(), 1);
    // the painted shade, over the surface each corner stands for
    const Floats* const col = mat.vertexColors && !geo.color.empty() ? &geo.color : nullptr;
    Doubles sums(size_t(nv) * 2);
    for (int t = 0; t < corners; t += 3) {
      const int a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const double ux = double(pos[b]) - pos[a], uy = double(pos[b + 1]) - pos[a + 1], uz = double(pos[b + 2]) - pos[a + 2], vx = double(pos[c]) - pos[a], vy = double(pos[c + 1]) - pos[a + 1], vz = double(pos[c + 2]) - pos[a + 2];
      const double area = hyp(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) + 1e-12;
      for (const int v : {a, b, c}) sums[(v / 3) * 2] += area * (col ? (double((*col)[v]) + (*col)[v + 1] + (*col)[v + 2]) / 3 : 1), sums[(v / 3) * 2 + 1] += area;
    }
    List<int> idx, reg;
    // (one side of a face is cut as the other is in a mirror; behind an eye there is nothing to see)
    const int half = face ? face->cols >> 1 : 0, vc = face ? face->cols + 1 : 1;
    const auto side = [&](int v) { return (v - face->base) % vc >= half; };
    for (int t = 0; t < corners; t += 3) {
      const int a = ix[t], b = ix[t + 1], c = ix[t + 2];
      if (!fine.empty() && fine.count(m.piece[a])) continue;
      if (face && !(region[t / 3] != EYE && side(a) && side(b) && side(c))) continue;
      idx.insert(idx.end(), {a, b, c}), reg.push_back(region[t / 3]);
    }
    Pieces done = drawn[i] ? Pieces{idx, reg} : cut({.pos = pos, .idx = idx, .nor = nor, .size = size, .give = give, .pin = pin, .region = reg, .seen = seen, .sums = sums, .parts = 2, .tall = tall, .si = geo.skinIndex, .sw = geo.skinWeight, .slim = slim, .apart = apart, .steps = opts.steps});

    if (face) {
      const auto over = [&](int v) { const int j = (v - face->base) % vc; return v - j + (face->cols - j); };
      // (one with all its corners on the middle line stands on edge there, a fin before its own likeness)
      const auto line = [&](int v) { return over(v) == v || (v - face->base) % vc == face->cols; };
      const Pieces all = std::exchange(done, {});
      for (size_t t = 0; t < all.tri.size(); t += 3) if (!line(all.tri[t]) || !line(all.tri[t + 1]) || !line(all.tri[t + 2])) done.tri.insert(done.tri.end(), {all.tri[t], all.tri[t + 1], all.tri[t + 2]}), done.region.push_back(all.region[t / 3]);
      // (their sums were for a half: the middle line has only one side's, which is as much on either)
      for (size_t t = 0, n = done.tri.size(); t < n; t += 3) {
        const int a = done.tri[t], b = done.tri[t + 1], c = done.tri[t + 2], A = over(a), B = over(b), C = over(c);
        for (const auto& [v, w] : {std::pair{a, A}, std::pair{b, B}, std::pair{c, C}}) sums[w * 2] = sums[v * 2], sums[w * 2 + 1] = sums[v * 2 + 1], seen[w] = std::max(seen[v], seen[w]);
        done.tri.insert(done.tri.end(), {A, C, B}), done.region.push_back(int(done.region[t / 3]));
      }
    }

    // what nobody sees goes; what is left stands out by half of what flat sides cut off a round form
    Facets f{.piece = &p, .pos = pos};
    List<int>& tri = f.tri;
    List<int> regions;
    for (size_t t = 0; t < done.tri.size(); t += 3) if (seen[done.tri[t]] || seen[done.tri[t + 1]] || seen[done.tri[t + 2]]) tri.insert(tri.end(), {done.tri[t], done.tri[t + 1], done.tri[t + 2]}), regions.push_back(done.region[t / 3]);
    Doubles swell(nv), count(nv);
    for (size_t t = 0; t < tri.size(); t += 3)
      for (int k = 0; k < 3; k++) {
        const int v = tri[t + k];
        for (const int w : {tri[t + (k + 1) % 3], tri[t + (k + 2) % 3]}) {
          swell[v] += (double(pos[v * 3]) - pos[w * 3]) * nor[v * 3] + (double(pos[v * 3 + 1]) - pos[w * 3 + 1]) * nor[v * 3 + 1] + (double(pos[v * 3 + 2]) - pos[w * 3 + 2]) * nor[v * 3 + 2];
          count[v]++;
        }
      }
    const double rough = stuff.crumple * K;
    // (further off by more, for the sides are longer; the most for bare skin, which is of another colour: cloth that went in so far would come away from the next at its hem)
    const double tuck = 0.008 * K * (p.key == "body_skin" ? min(coarse, 2.2) : sqrt(coarse));
    for (int v = 0; v < nv; v++) {
      if (count[v] == 0) continue;
      const double b = broad[v];
      double d = face ? 0 : clamp((0.55 * swell[v]) / count[v] / 4, -0.004 * K, 0.009 * K);
      // (what goes in under another surface goes in steeply: two that part at a glance would cross in shreds)
      if (covered.layers[i][v] && covered.gap[i][v] < 0.025 * K && !drawn[covered.by[i][v]]) d = min(d, 0) - min(tuck, 0.15 * b);
      else if (rough != 0) d += min(rough, 0.06 * b) * noise(pos[v * 3] / K, pos[v * 3 + 1] / K, pos[v * 3 + 2] / K, 0.05, 7);
      // (cloth that hangs on cloth that hangs: the two swing, and no two flat sides of theirs swing quite alike)
      const int on = covered.under[i].tri[size_t(v) * TOUCH];
      if (m.loose[v] && on >= 0 && field.free[on / 4]) d += 0.007 * K;
      for (int q = 0; q < 3; q++) f.pos[v * 3 + q] = float(f.pos[v * 3 + q] + nor[v * 3 + q] * d);
    }

    // one tone to a triangle
    const double light = stuff.tone[0] / sqrt(coarse), warm = stuff.tone[1] / sqrt(coarse);
    const DataTexture* const paint = p.sink->uniqueUV && mat.map && !mat.map->data.empty() ? mat.map.get() : nullptr;
    f.tone.resize(tri.size());
    for (size_t t = 0; t < tri.size(); t += 3) {
      const int a = tri[t], b = tri[t + 1], c = tri[t + 2];
      const auto mid = [&](int q) { return (double(pos[a * 3 + q]) + pos[b * 3 + q] + pos[c * 3 + q]) / K; };
      const double x = mid(0), y = mid(1), z = mid(2);
      const double l = 1 + light * (2 * chance(x, y, z, i) - 1), w = warm * (2 * chance(x, y, z, i + 0.5) - 1);
      double shade = 0;
      for (const int v : {a, b, c}) shade += sums[v * 2] / either(sums[v * 2 + 1], 1) / 3;
      const double s = (1 - (1 - shade) * 0.6) * l * ROOM;
      f.tone[t] = float(s * (1 + w)), f.tone[t + 1] = float(s), f.tone[t + 2] = float(s * (1 - 1.3 * w));
      if (!paint) continue;
      V3 got = sample(*paint, geo.uv, a, b, c);
      const int part = regions[t / 3];
      // (the lips are the skin's own colour, deeper, with some of the mouth's in it; inside the lids and the mouth it is dark)
      if (part && who) for (int q = 0; q < 3; q++) got[q] = part == TEETH ? 0.8 * got[q] : part == MOUTH ? 0.35 * got[q] : lerp(skin[q] * (part == LIP_UP ? 0.42 : 0.56), lip[q], 0.3);
      for (int q = 0; q < 3; q++) f.tone[t + q] = float(f.tone[t + q] * got[q]);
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
  const List<Floats> lift = settle(kept, field, order, 0.0225 * K, 0.002 * K, 0.02 * K);
  for (int i = 0; i < N; i++) {
    Facets& f = out[i];
    List<uint8_t> once(f.pos.size() / 3);
    // (a narrow thing by no more than a part of its own breadth: a corner of a moustache would stand up beside the nose)
    for (const int v : f.tri) {
      if (std::exchange(once[v], 1)) continue;
      for (int q = 0; q < 3; q++) f.pos[v * 3 + q] = float(f.pos[v * 3 + q] + facing[i][v * 3 + q] * min(lift[i][v], max(0.007 * K, 0.35 * breadth[i][v])));
    }
  }
  std::erase_if(out, [](const Facets& f) { return f.tri.empty(); });
  return out;
}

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
    for (const Facets& f : facets(own, K, nullptr, {.thing = true})) out.emplace_back(which[f.piece - as.data()], facetGeometry(f));
  }
  return out;
}

Geometry facetGeometry(const Facets& f) {
  const Geometry& from = *f.piece->geometry;
  const int n = int(f.tri.size());
  const Floats& p = f.pos;
  Geometry g;
  const auto pick = [&](const auto& a, int per) {
    std::decay_t<decltype(a)> out(size_t(n) * per);
    for (int i = 0; i < n; i++) for (int k = 0; k < per; k++) out[size_t(i) * per + k] = a[size_t(f.tri[i]) * per + k];
    return out;
  };
  g.normal.resize(size_t(n) * 3), g.color8.resize(size_t(n) * 3);
  for (int t = 0; t < n; t += 3) {
    const int a = f.tri[t] * 3, b = f.tri[t + 1] * 3, c = f.tri[t + 2] * 3;
    const double ux = double(p[b]) - p[a], uy = double(p[b + 1]) - p[a + 1], uz = double(p[b + 2]) - p[a + 2], vx = double(p[c]) - p[a], vy = double(p[c + 1]) - p[a + 1], vz = double(p[c + 2]) - p[a + 2];
    const double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = either(hyp(x, y, z), 1);
    for (int k = 0; k < 3; k++) {
      const V3 way{x / l, y / l, z / l};
      for (int q = 0; q < 3; q++) g.normal[(t + k) * 3 + q] = float(way[q]), g.color8[(t + k) * 3 + q] = static_cast<uint8_t>(round(clamp(f.tone[t + q], 0, 1) * 255));
    }
  }
  g.position = pick(p, 3);
  if (f.glow) {
    g.uv.resize(size_t(n) * 2);
    for (int i = 0; i < n; i++) g.uv[i * 2] = (*f.glow)[i / 3];
  }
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
      to.color[i * 3 + q] = float(((double(m.color[f.tri[t] * 3 + q]) + m.color[f.tri[t + 1] * 3 + q] + m.color[f.tri[t + 2] * 3 + q]) / 3) * f.tone[t + q]);
    }
  }
  g.index.resize(n);
  std::iota(g.index.begin(), g.index.end(), 0u);
  return g;
}

}  // namespace fx::facet
