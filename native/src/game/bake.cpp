#include "bake.h"

#include <deque>
#include <iterator>

#include "../core/math.h"
#include "../core/turn.h"
#include "../core/weld.h"
#include "../textures.h"
#include "arms.h"
#include "atlas.h"
#include "hidden.h"
#include "pack.h"
#include "simplify.h"

namespace fx::game {

namespace {

/** What light a painted byte gives back. */
const std::array<double, 256>& LIGHT() {
  static const auto of = [] { std::array<double, 256> a; for (int i = 0; i < 256; i++) a[i] = pow(i / 255.0, 2.2); return a; }();
  return of;
}
/** The bones of what swings away from what is under it. */
const std::array<bool, BONE_COUNT>& SWAYS() {
  static const auto of = [] {
    std::array<bool, BONE_COUNT> a{};
    for (Bone b : {Cape1, Cape2, Cape3, Cape4}) a[b] = true;
    for (Bone b : HANG_BONES) a[b] = true;
    return a;
  }();
  return of;
}
/** Small things worn on the face: at a triangle budget they are the first to lose their shape, and the first to be looked at. */
bool faceWear(const Str& key) { return startsWith(key, "glasses_") || startsWith(key, "beard_") || startsWith(key, "mask_"); }
/** How much dearer a line of what sheathes a thing that is out is than one of anything else. */
constexpr double SHEATH = 4;
/** Layers that lie on each other keep this much between them while they are thinned (a length for a figure of reference size), or what they had if that was less. */
constexpr double ROOM = 0.0005;
/**
 * How far out of place anything of a thing that stands alone may be, as a share of its size, at levels 1 to 3: with no
 * end to it, a thing whose boxes alone are over its budget lost everything else of it (an accordion its case).
 */
constexpr double BEARS[] = {0.02, 0.035, 0.06};
static double extent(const List<const GamePiece*>& used) {
  Bounds b;
  for (const GamePiece* u : used) b.take(u->geometry->position);
  return hyp(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]);
}
/** Triangles left free in a budget for each weld that is made after thinning. */
constexpr int SEW_ROOM = 6;
/** Where one inked tile lives in the atlas: a band across its whole width, so the tile repeats freely along it. */
struct Strip {
  Str key;
  const std::vector<uint8_t>* data;
  int size;
  /** Atlas row of the first whole tile, and how many tiles deep the band is. */
  int y;
  double deep;
};

/**
 * The smallest budget at which a figure is held to `SWINGS` (one with no budget always is). Under it there are not
 * the lines for them: at 2,500 the trousers under a coat took over a hundred triangles more for the poses and the
 * back of the coat's skirt four, and more of the one came through the other than with neither held.
 */
constexpr double HELD = 4000;

/** A picture at another size: each pixel the mean of those under it, and with `ink` a fifth of the darkest of them, which keeps pen lines from washing out altogether. Three bytes a pixel. */
List<uint8_t> shrunk(const std::vector<uint8_t>& src, int S, int m, bool ink) {
  const double f = double(S) / m;
  List<uint8_t> o(size_t(m) * m * 3);
  for (int j = 0, q = 0; j < m; j++) for (int i = 0; i < m; i++, q += 3) {
    const int x0 = static_cast<int>(floor(i * f)), x1 = max(x0 + 1, static_cast<int>(floor((i + 1) * f))), y0 = static_cast<int>(floor(j * f)), y1 = max(y0 + 1, static_cast<int>(floor((j + 1) * f))), n = (x1 - x0) * (y1 - y0);
    std::array<int, 3> sum{}, lowest{255, 255, 255};
    for (int y = y0; y < y1; y++) for (int x = x0; x < x1; x++) for (int c = 0; c < 3; c++) {
      const int v = src[size_t((y % S) * S + x % S) * 4 + c];
      sum[c] += v;
      if (v < lowest[c]) lowest[c] = v;
    }
    for (int c = 0; c < 3; c++) o[q + c] = static_cast<uint8_t>(round(ink ? 0.8 * (double(sum[c]) / n) + 0.2 * lowest[c] : double(sum[c]) / n));
  }
  return o;
}
/** A byte as a `Uint8Array` takes a number. */
uint8_t byte(double x) { return static_cast<uint8_t>(toInt(x)); }
uint16_t step(double c) { return static_cast<uint16_t>(max(0.0, min(65535.0, round(c * 65535)))); }

/** One mesh of the build while it is welded. */
struct Welded {
  Floats pos, nor, uv;
  List<uint16_t> col;
  List<uint8_t> ink, si, sw;
  List<uint32_t> idx;
  List<Floats> moved, turned, tinted;
  Opt<Named<GameChannel>> channels;
  int count() const { return static_cast<int>(pos.size() / 3); }
};

/** What lies on what among pieces that are in one place together, which is the same for every level that shows the same of them. */
struct Found {
  List<const GamePiece*> used, inside;
  Lines lines;
  bool face, alone;
  /** Of each what a level shows, where that is not all of it. */
  std::deque<List<uint32_t>> fewer;
  /** By piece as the rays count them, two numbers: which of `used` it is of, and which of its grids, -1 for what is none. */
  List<int> gridOf;
  List<CoverMesh> cover;
  Opt<Field> field;
  CoverResult covered;
  /** By grid of each: how much dearer its lines are for being what sheathes a thing. */
  List<Floats> cares;
  int hidden = 0;
};
/** Pieces laid out for one level: what is left of each, how far it is moved, and how it looks then. */
struct Laid {
  List<const GamePiece*> list;
  List<List<uint32_t>> idx;
  List<Floats> lift;
  List<Spread> look;
  int hidden = 0;
  double worst = 0;
};

struct Bake {
  const double K;
  const GameSettings opts;
  const Doubles& joints;
  /** What was found for a level before, or is for this one. */
  List<std::shared_ptr<Found>>& known;
  List<Floats> poses;
  /** Each piece's triangles, but for the small things that read smaller than this build shows (`Sink.small`): those go whole and are not among them. */
  std::unordered_map<const GamePiece*, List<uint32_t>> fewer;
  List<const DataTexture*> pictures;

  const List<uint32_t>& shown(const GamePiece& p) {
    if (const auto had = fewer.find(&p); had != fewer.end()) return had->second;
    const List<uint32_t>& all = p.geometry->index;
    const List<int>& g = p.sink->grids;
    const Doubles& s = p.sink->small;
    List<uint32_t> out;
    for (size_t k = 0; k < s.size(); k += 2) if (s[k + 1] < opts.smallest) {
      const int a = static_cast<int>(s[k]) * 3;
      out.push_back(g[a]), out.push_back(g[a] + g[a + 1] * g[a + 2]);
    }
    if (out.empty()) return all;
    List<uint32_t>& keep = fewer[&p];
    for (size_t t = 0; t < all.size(); t += 3) {
      bool gone = false;
      for (size_t k = 0; k < out.size() && !gone; k += 2) gone = all[t] >= out[k] && all[t] < out[k + 1];
      if (!gone) for (int c = 0; c < 3; c++) keep.push_back(all[t + c]);
    }
    return keep;
  }
  /** Shapes laid over the pieces go with their vertices: a face's (`shapeFace`) where they are asked for, and what bends a thing always. */
  const List<Morph>& moves(const GamePiece& p) const {
    static const List<Morph> none;
    return opts.face || !p.thing.empty() ? p.geometry->morphs : none;
  }
  static const Morph* named(const List<Morph>& all, const Str& name) { for (const Morph& m : all) if (m.name == name) return &m; return nullptr; }
  static const Floats* painted(const GamePiece& p) { return p.material->vertexColors && !p.geometry->color.empty() ? &p.geometry->color : nullptr; }
  static const DataTexture* mapOf(const GamePiece& p) { return p.material->map ? p.material->map.get() : nullptr; }
  /** What a picture is told by: the tiles by their names, one painted for this figure by itself. */
  Str idOf(const DataTexture* t) {
    auto at = std::find(pictures.begin(), pictures.end(), t);
    if (at == pictures.end()) at = pictures.insert(pictures.end(), t);
    return "@" + std::to_string(at - pictures.begin());
  }
  Str nameOf(const DataTexture* t) { return t->name.empty() ? idOf(t) : t->name; }

  std::shared_ptr<Found> find(const List<const GamePiece*>& used, const List<const GamePiece*>& inside, bool alone);
  Laid lay(List<const GamePiece*> used, double target, double each, const List<const GamePiece*>& inside, bool alone = false);
  Laid lay(const List<GamePiece>& pieces);
  GameData bake(const List<GamePiece>& pieces, const Laid& laid);
};

/** How wide the cells are that rays go through. */
constexpr double CELL = 0.0225;

/** Step 1 for pieces that are in one place together, the figure or one thing that is out: what is covered, and what is line work, grids only millimetres across. */
std::shared_ptr<Found> Bake::find(const List<const GamePiece*>& used, const List<const GamePiece*>& inside, bool alone) {
  for (const auto& f : known) {
    if (f->used != used || f->inside != inside || f->alone != alone || f->lines != opts.lines || f->face != opts.face) continue;
    bool same = true;
    for (size_t i = 0; i < used.size() && same; i++) same = f->cover[i].idx == &shown(*used[i]) || *f->cover[i].idx == shown(*used[i]);
    if (same) return f;
  }
  const auto found = std::make_shared<Found>();
  found->used = used, found->inside = inside, found->lines = opts.lines, found->face = opts.face, found->alone = alone;
  auto& [_, _i, _l, _f, _a, _w, gridOf, cover, field_, covered, cares, hidden] = *found;
  const int N = static_cast<int>(used.size());
  int pieceId = 1;
  PieceSet lines;
  gridOf.resize(2);
  const auto piece = [&](int i, int grid) { gridOf.push_back(i), gridOf.push_back(grid); return pieceId++; };
  // the meshes of one part (`bottom_main`, `bottom_band`) are of one kin
  List<Str> kins;
  const auto kin = [&](const Str& key) {
    const Str slot = key.substr(0, key.find('_'));
    const auto at = std::find(kins.begin(), kins.end(), slot);
    if (at != kins.end()) return static_cast<int>(at - kins.begin());
    kins.push_back(slot);
    return static_cast<int>(kins.size()) - 1;
  };
  cover.resize(N);
  for (int i = 0; i < N; i++) {
    const GamePiece& p = *used[i];
    CoverMesh& c = cover[i];
    const Geometry& geo = *p.geometry;
    const Floats& pos = geo.position;
    const int nv = static_cast<int>(pos.size() / 3);
    c.pos = &pos, c.nor = &geo.normal, c.idx = &shown(p) == &geo.index ? &geo.index : &found->fewer.emplace_back(shown(p)), c.si = &geo.skinIndex, c.sw = &geo.skinWeight;
    c.piece.assign(nv, piece(i, -1));
    const List<int>& g = p.sink->grids;
    List<int> small;
    for (size_t k = 0; k < p.sink->small.size(); k += 2) small.push_back(static_cast<int>(p.sink->small[k]));
    for (int k = 0; k < int(g.size()); k += 3) {
      const int id = piece(i, k / 3), base = g[k], R = g[k + 1], C = g[k + 2];
      std::fill(c.piece.begin() + min(base, nv), c.piece.begin() + min(base + R * C, nv), id);
      double wide = 0;
      for (int r = 0; r < R && wide < 0.006 * K; r++) {
        V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
        for (int v = (base + r * C) * 3, e = v + C * 3; v < e; v += 3) for (int a = 0; a < 3; a++) lo[a] = min(lo[a], double(pos[v + a])), hi[a] = max(hi[a], double(pos[v + a]));
        wide = max(wide, hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]));
      }
      if (wide < 0.006 * K && !includes(small, k / 3)) lines.insert(id);
    }
    c.loose.assign(nv, 0);
    const List<int>& free = p.sink->loose;
    for (size_t k = 0; k < free.size(); k += 2) std::fill(c.loose.begin() + free[k], c.loose.begin() + min(free[k + 1], nv), uint8_t(1));
    // a cloak swings on its own bones, a pouch and a pendant on theirs
    const auto& sways = SWAYS();
    for (int v = 0; v < nv; v++) for (int k = 0; k < 4; k++) if (geo.skinWeight[v * 4 + k] > 0.2 && sways[geo.skinIndex[v * 4 + k]]) c.loose[v] = 1;
    c.solid = !p.material->transparent;
    c.kin = kin(p.key);
  }
  Field& field = field_.emplace(cover, CELL * K);
  // lines drawn on a surface (seams, a check, stitches) are finer than this build's triangles: they go
  // (of a thing only what lies on it for most of its length: a stick of incense stands in its holder by a fifth)
  const PieceSet fine = opts.lines != Lines::None ? PieceSet() : lyingOn(field, cover, lines, 0.006 * K, alone ? 0.6 : 0.2);
  covered = findCovered(field, cover, 0.03 * K, {0.01 * K, 0.035 * K}, fine, 0.06 * K);
  // (what of a surface is inside a limb that will be sewn to it is out of sight as well: nothing is spent on it)
  for (int i = 0; i < N; i++) {
    const GamePiece& p = *used[i];
    const List<uint32_t>& ix = *cover[i].idx;
    List<uint8_t>& hid = covered.hidden[i];
    // (and what a face shape brings to light is not hidden for good)
    const List<int>& bare = p.sink->shown;
    for (size_t k = 0; k < bare.size() && !moves(p).empty(); k += 2) {
      const auto in = [&](uint32_t v) { return int(v) >= bare[k] && int(v) < bare[k + 1]; };
      for (size_t t = 0; t < ix.size(); t += 3) if (in(ix[t]) && in(ix[t + 1]) && in(ix[t + 2])) hid[t / 3] = 0;
    }
    for (const Sew& s : p.sink->sews) {
      List<uint8_t> under(cover[i].piece.size(), 0);
      for (int v : s.buried) under[v] = 1;
      for (size_t t = 0; t < ix.size(); t += 3) if (under[ix[t]] && under[ix[t + 1]] && under[ix[t + 2]]) hid[t / 3] = 1;
    }
  }
  for (const auto& h : covered.hidden) for (uint8_t x : h) hidden += x;

  // What sheathes a kept thing keeps its shape longest: thinned like the rest, a scabbard is a three-sided
  // spike with the blade through its side. Found from inside: the surfaces of the part that keeps the
  // thing which the thing's own surface faces the back of, the leather and the fittings round it. Their
  // rings keep six sides: a throat and the leather under it are millimetres apart, and with fewer each
  // keeps corners of its own.
  cares.resize(N);
  for (int i = 0; i < N; i++) {
    cares[i].assign(used[i]->sink->grids.size() / 3, 1);
    for (int g : used[i]->sink->firm) cares[i][g] = SHEATH;
  }
  std::unordered_map<int, PieceSet> met;
  for (const GamePiece* p : inside) {
    if (!p->kept) continue;
    const Mat4& m = p->kept->at;
    const Floats& pos = p->geometry->position;
    const List<uint32_t>& ix = p->geometry->index;
    const Str slot = p->kept->slot + "_";
    Vec3 a, b, c, n, o;
    for (size_t t = 0; t < ix.size(); t += 3) {
      a.fromArray(pos, ix[t] * 3).applyMatrix4(m), b.fromArray(pos, ix[t + 1] * 3).applyMatrix4(m), c.fromArray(pos, ix[t + 2] * 3).applyMatrix4(m);
      b.sub(a), c.sub(a), n.crossVectors(b, c);
      if (n.lengthSq() < 1e-16) continue;
      n.normalize();
      // from points a centimetre apart: a blade is four rings of corners, none of them inside the band round its middle
      const int steps = static_cast<int>(min(24.0, max(1.0, ceil(max(b.length(), c.length()) / (0.01 * K)))));
      for (int u = 0; u < steps; u++) for (int w = 0; u + w < steps; w++) {
        o.copy(a).addScaledVector(b, (u + 1.0 / 3) / steps).addScaledVector(c, (w + 1.0 / 3) / steps);
        field.cast(o.x, o.y, o.z, n.x, n.y, n.z, 0.03 * K, 0, [&](int piece, double, bool behind, int tri, double, double) {
          if (!behind || gridOf[piece * 2 + 1] < 0 || !startsWith(used[gridOf[piece * 2]]->key, slot)) return;
          met[piece].insert(tri);
        });
      }
    }
  }
  // a sixth of the surface at the least: the strap a scabbard hangs from passes it, and is no part of it
  for (const auto& [id, tris] : met) {
    const int i = gridOf[id * 2], k = gridOf[id * 2 + 1] * 3;
    const List<int>& g = used[i]->sink->grids;
    if (double(tris.size()) >= max(3.0, ((g[k + 1] - 1) * (g[k + 2] - 1)) / 3.0)) cares[i][k / 3] = SHEATH;
  }
  known.push_back(found);
  return found;
}

/** Steps 1 and 2 for them. */
Laid Bake::lay(List<const GamePiece*> used, double target, double each, const List<const GamePiece*>& inside, bool alone) {
  const int N = static_cast<int>(used.size());
  // (a thing that is out is thinned to its budget, but never past what its shape can bear, by its size)
  const double bears = alone && opts.lod && !std::isfinite(opts.tolerance) ? BEARS[opts.lod - 1] * extent(used) : opts.tolerance * K;
  const auto found = find(used, inside, alone);
  const List<int>& gridOf = found->gridOf;
  const List<CoverMesh>& cover = found->cover;
  Field& field = *found->field;
  const CoverResult& covered = found->covered;
  const List<Floats>& cares = found->cares;
  Laid laid;
  laid.hidden = found->hidden;

  // 2. thin to the budget, or to what may be lost
  // (the lines that stay: a part's own, and those of its small forms that this build shows)
  const auto framed = [&](const GamePiece& p) {
    List<int> out = p.sink->frame;
    const auto add = [&](const Doubles& small) { for (size_t k = 0; k < small.size(); k += 4) if (small[k + 3] >= opts.smallest) for (int c = 0; c < 3; c++) out.push_back(static_cast<int>(small[k + c])); };
    add(p.sink->forms);
    if (!moves(p).empty()) add(p.sink->moving);
    return out;
  };
  // the painted face: its lines are drawn where the head's rows run, and a row that goes takes them with it
  const auto picture = [&](const GamePiece& p) -> Opt<Painting> {
    const DataTexture* map = (p.key == "body_head" || p.key == "body_eye") && p.sink->uniqueUV ? mapOf(p) : nullptr;
    if (!map || map->data.empty()) return {};
    return Painting{&p.geometry->uv, &map->data, map->width};
  };
  // What lies on what, for layers that are thinned to a budget: each vertex's place on the grid under it and the one over it.
  // Only where one of the two is a hat's. Order held costs triangles, and held everywhere it takes a tenth of level 3
  // from what is not held: a cloak halves and its lining comes through. A body's layers are lifted clear afterwards
  // (`settle`), which did not keep a band on its shell or a cap's cuff over hair. And `sheet`: what is found under cloth
  // that hangs, which is the other face of its own sheet and hanging cloth of its own part. A cloak and its lining are
  // a finger apart and nothing lifts them clear: one that loses a fold the other keeps cuts straight through it. The
  // band round a skirt ends inside the skirt without the row at the hem's edge.
  const auto hat = [&](int i) { return startsWith(used[i]->key, "hat_"); };
  // A cape's cloth that is worn on the head is its hood. Only there: with the far face of every thin thing held, a board
  // carried on a back lost its deck at level 1.
  const auto hood = [&](int i, int v) {
    if (!startsWith(used[i]->key, "cape_")) return false;
    double w = 0;
    for (int k = 0; k < 4; k++) if ((*cover[i].si)[v * 4 + k] == Head) w += (*cover[i].sw)[v * 4 + k];
    return w > 0.5;
  };
  const auto lie = [&](const Touch& touch, int i, bool sheet = false) {
    const int n = static_cast<int>(touch.tri.size());
    Lie out{TOUCH, List<int>(n, -1), List<int>(n, 0), Floats(n, 0), Floats(n, 0), Floats(n, 0)};
    const bool own = hat(i);
    for (int v = 0, o = 0; v < n; v++) {
      // those that are grids, moved up to the front of the vertex's places
      if (v % TOUCH == 0) o = v;
      const int t = touch.tri[v];
      if (t < 0) continue;
      const int j = field.tri[t], a = field.tri[t + 1], b = field.tri[t + 2], c = field.tri[t + 3];
      const int id = cover[j].piece[a], k = gridOf[id * 2 + 1];
      if (k < 0 || cover[j].piece[b] != id || cover[j].piece[c] != id) continue;
      // a hood is cloth with a lining as a cloak is, 6 mm apart, and does not hang: its other face is the one of its own part that faces the other way
      const int q = v / TOUCH;
      const Floats &ni = *cover[i].nor, &nj = *cover[j].nor;
      const auto lined = [&] { return sheet && cover[i].kin == cover[j].kin && hood(i, q) && double(ni[q * 3]) * nj[a * 3] + double(ni[q * 3 + 1]) * nj[a * 3 + 1] + double(ni[q * 3 + 2]) * nj[a * 3 + 2] < 0; };
      if (!(own || hat(j) || (sheet && cover[i].loose[q]) || lined())) continue;
      const List<int>& g = used[j]->sink->grids;
      const int base = g[k * 3], C = g[k * 3 + 2];
      const double u = touch.at[v * 3], w = touch.at[v * 3 + 1];
      const int ra = (a - base) / C, rb = (b - base) / C, rc = (c - base) / C, ca = (a - base) % C, cb = (b - base) % C, cc = (c - base) % C;
      out.mesh[o] = j;
      out.grid[o] = k;
      out.row[o] = float(ra + u * (rb - ra) + w * (rc - ra));
      out.col[o] = float(ca + u * (cb - ca) + w * (cc - ca));
      out.gap[o++] = touch.at[v * 3 + 2];
    }
    return out;
  };
  List<ThinMesh> mesh(N);
  for (int i = 0; i < N; i++) {
    const GamePiece& p = *used[i];
    const Geometry& geo = *p.geometry;
    ThinMesh& m = mesh[i];
    m.pos = &geo.position, m.si = &geo.skinIndex, m.sw = &geo.skinWeight;
    for (const Floats& b : poses) m.poses.push_back(swung(geo.position, geo.skinIndex, geo.skinWeight, b));
    m.idx = cover[i].idx, m.grids = &p.sink->grids, m.hidden = &covered.hidden[i];
    m.care = p.key == "body_head" ? 2.5 : p.key == "body_eye" ? 4 : target != 0 && faceWear(p.key) ? 3 : 1;
    m.cares = cares[i];
    for (float c : cares[i]) m.sides.push_back(c > 1 ? 6 : 3);
    m.col = painted(p);
    for (const Morph& shape : moves(p)) m.moves.push_back(&shape.position);
    m.paint = picture(p), m.frame = framed(p), m.pockets = p.sink->pockets, m.whole = p.key == "body_skin";
    m.id = i, m.nor = cover[i].nor;
    if (target != 0) m.under = lie(covered.under[i], i, true), m.over = lie(covered.above[i], i);
  }
  // a thing at home is thinned by itself, to the budget of a thing, and the figure to what that leaves
  Named<List<int>> sets{{"", {}}};
  for (int i = 0; i < N; i++) sets[used[i]->home && !used[i]->thing.empty() ? (used[i]->kept ? used[i]->kept->slot : Str("undefined")) + " " + used[i]->thing : Str()].push_back(i);
  laid.idx.resize(N);
  // An arm is sewn to the trunk it lies on, and a hand to its forearm, once both are as coarse as they will be
  // (`sewLater`): the band may take a few triangles more than what it replaces, and they are left room for; a weld
  // that would still go over the budget is not made.
  List<std::pair<int, const Sew*>> sewn;
  double left = target;
  for (auto set = sets.rbegin(); set != sets.rend(); ++set) {
    const bool thing = !set->first.empty();
    const List<int>& list = set->second;
    List<std::pair<int, const Sew*>> sews;
    if (!thing) for (int i : list) for (const Sew& s : used[i]->sink->sews) sews.emplace_back(i, &s);
    const double most = thing ? each : target != 0 ? max(left, target / 2) : 0;
    List<const ThinMesh*> these;
    for (int i : list) these.push_back(&mesh[i]);
    ThinResult t = thin(these, most != 0 ? max(most / 2, most - SEW_ROOM * double(sews.size())) : 0, 0.1 * K, bears, std::isfinite(opts.tolerance) ? 0.01 * K : 0, ROOM * K, alone);
    for (size_t k = 0; k < list.size(); k++) laid.idx[list[k]] = std::move(t.idx[k]);
    if (thing) left -= t.triangles;
    else laid.worst = t.worst;
    int count = t.triangles;
    for (const auto& [i, s] : sews) {
      const List<uint32_t>& was = laid.idx[i];
      List<uint32_t> now = sewLater(*cover[i].pos, used[i]->sink->grids, used[i]->geometry->uv, was, *s);
      const int more = (static_cast<int>(now.size()) - static_cast<int>(was.size())) / 3;
      if (now == was || (most != 0 && count + more > most)) continue;
      laid.idx[i] = std::move(now);
      count += more;
      sewn.emplace_back(i, s);
    }
  }

  // which vertices are still drawn, which of them were in sight in the full build, and which of
  // those stand where a cover begins: on the rim of what it hides
  struct Marks { List<uint8_t> kept, seen, rim; };
  List<Marks> marks(N);
  for (int i = 0; i < N; i++) {
    const size_t nv = cover[i].pos->size() / 3;
    Marks& m = marks[i];
    m.kept.assign(nv, 0), m.seen.assign(nv, 0), m.rim.assign(nv, 0);
    for (uint32_t v : laid.idx[i]) m.kept[v] = 1;
    const List<uint32_t>& ix = *cover[i].idx;
    const List<uint8_t>& hid = covered.hidden[i];
    for (size_t t = 0; t < ix.size(); t += 3) if (!hid[t / 3]) m.seen[ix[t]] = m.seen[ix[t + 1]] = m.seen[ix[t + 2]] = 1;
    for (size_t t = 0; t < ix.size(); t += 3) if (hid[t / 3]) for (int k = 0; k < 3; k++) m.rim[ix[t + k]] = m.seen[ix[t + k]];
  }
  // Layers that lay millimetres apart are coarse polygons now, with their corners in different places,
  // and the lower one comes through. Where nothing moved by as much as the lines drawn on a surface
  // stand off it (level 0), every layer is where the full build has it. Otherwise two things are done.
  const bool coarse = laid.worst > 0.0006 * K;
  // What is left of each piece carries the shade and the facing of what went. Along that facing it is moved, too:
  // the edge of a strap faces sideways, and lifted clear of the shirt that way the strap gets wider and no higher.
  List<Spread>& look = laid.look;
  for (int i = 0; i < N; i++) look.push_back(spread(painted(*used[i]), *cover[i].nor, *cover[i].pos, used[i]->sink->grids, marks[i].kept, marks[i].seen, covered.down[i]));
  // How far thinning moved the surface, block by block: the furthest a point that went stood off the
  // straight run between the corners that stayed. Not the worst of the figure, nor of a garment: a face
  // that keeps its shape longest and a helmet down to eleven corners are a long way apart, and a
  // trouser leg is straight at the knee whatever its seat does.
  List<Floats> moved(N);
  for (int i = 0; i < N; i++) {
    Floats& out = moved[i];
    const Floats &p = *cover[i].pos, &n = *cover[i].nor;
    out.assign(p.size() / 3, 0);
    if (!coarse) continue;
    const List<uint8_t>& kept = marks[i].kept;
    const List<int>& g = used[i]->sink->grids;
    for (size_t k = 0; k < g.size(); k += 3) {
      const int base = g[k], R = g[k + 1], C = g[k + 2];
      List<int> rows, cols;
      for (int r = 0; r < R; r++) for (int q = 0; q < C; q++) if (kept[base + r * C + q]) { rows.push_back(r); break; }
      for (int q = 0; q < C; q++) for (int r = 0; r < R; r++) if (kept[base + r * C + q]) { cols.push_back(q); break; }
      for (size_t a = 0; a + 1 < rows.size(); a++) for (size_t b = 0; b + 1 < cols.size(); b++) {
        const int r0 = rows[a], r1 = rows[a + 1], c0 = cols[b], c1 = cols[b + 1];
        if (r1 - r0 == 1 && c1 - c0 == 1) continue;
        const int v00 = (base + r0 * C + c0) * 3, v01 = (base + r0 * C + c1) * 3, v10 = (base + r1 * C + c0) * 3, v11 = (base + r1 * C + c1) * 3;
        double worst = 0;
        for (int r = r0; r <= r1; r++) for (int q = c0; q <= c1; q++) {
          const int v = (base + r * C + q) * 3;
          const double s = double(r - r0) / (r1 - r0), t = double(q - c0) / (c1 - c0);
          double e = 0;
          for (int x = 0; x < 3; x++) e += (p[v + x] - (p[v00 + x] * (1 - s) * (1 - t) + p[v01 + x] * (1 - s) * t + p[v10 + x] * s * (1 - t) + p[v11 + x] * s * t)) * n[v + x];
          if (abs(e) > worst) worst = abs(e);
        }
        for (int r = r0; r <= r1; r++) for (int q = c0; q <= c1; q++) if (float& to = out[base + r * C + q]; worst > to) to = float(worst);
      }
    }
  }
  // What a cover hides goes down until there is as much room between the two as thinning moved
  // either of them there: all the way where it was out of sight, less on the rim of that, where it
  // may slide out, and not at all where it only has something over it and shows all the same (the
  // cloth under the bands of a leg wrap).
  // An eyeball stays where it is: it lies in a hollow of the head made for it, in front of the hollow's floor and behind
  // the lids, and has no place in the order of layers (lifted clear of the floor it comes out through the lids).
  const auto one = [](const Str& key) { return key == "body_skin" || key == "body_head"; };
  List<Floats> tuck(N);
  for (int i = 0; i < N; i++) {
    const CoverMesh& c = cover[i];
    Floats& down = tuck[i];
    down.assign(c.pos->size() / 3, 0);
    if (!coarse || !c.solid) continue;
    const Floats &p = *c.pos, &n = look[i].nor, &far = covered.gap[i];
    const List<int> &by = covered.by[i], &at = covered.at[i];
    const auto& [kept, seen, rim] = marks[i];
    for (int v = 0; v < int(down.size()); v++) {
      if (!kept[v] || by[v] < 0 || (seen[v] && !rim[v])) continue;
      // (the neck goes in under the head by its own form, as a whole: corner by corner there are steps in it behind the ears)
      if (one(used[i]->key) && one(used[by[v]]->key)) continue;
      // what sheathes a thing has the thing in it: the leather under a scabbard's throat stays as wide as the blade
      if (const int g = gridOf[c.piece[v] * 2 + 1]; g >= 0 && cares[i][g] > 1) continue;
      // the room wanted: as far as this surface may have come up here, or its cover down
      const double room = max(double(moved[i][v]), double(moved[by[v]][at[v]]));
      double d = seen[v] ? min(0.012 * K, room - far[v]) : min(0.03 * K, 1.2 * room - far[v]);
      if (!(d > 0)) continue;
      // and never near the far side of the thing itself (the two faces of a shield, a strap, a finger),
      // nor so far that what shows of a thin thing gets thinner (the shaft of a spear on a back)
      const double share = seen[v] ? 0.1 : 0.4;
      field.cast(p[v * 3], p[v * 3 + 1], p[v * 3 + 2], -double(n[v * 3]), -double(n[v * 3 + 1]), -double(n[v * 3 + 2]), d / share, -1, [&](int, double t, bool behind, int, double, double) {
        if (behind && share * t < d) d = share * t;
      });
      down[v] = float(d);
    }
  }
  // Then every piece is kept clear of what lay under it in the full build, from the skin outwards:
  // it goes down no further than that, and up where that is not enough
  List<Floats>& lift = laid.lift;
  if (coarse) {
    List<CoverMesh> now = cover;
    for (int i = 0; i < N; i++) now[i].nor = &look[i].nor, now[i].idx = &laid.idx[i], now[i].solid = cover[i].solid && used[i]->key != "body_eye";
    lift = settle(now, field, covered.over, CELL * K, 0.002 * K, 0.012 * K, &tuck);
  } else lift = tuck;

  // the two ends of a ring are one line and the middle of a cap one point: what is there twice moves as one
  if (coarse) for (int i = 0; i < N; i++) {
    const Floats& pos = *cover[i].pos;
    Floats& up = lift[i];
    const List<int>& g = used[i]->sink->grids;
    const auto one = [&](int a, int b) {
      const double x = double(pos[a * 3]) - pos[b * 3], y = double(pos[a * 3 + 1]) - pos[b * 3 + 1], z = double(pos[a * 3 + 2]) - pos[b * 3 + 2];
      return x * x + y * y + z * z < 1e-12;
    };
    for (size_t k = 0; k < g.size(); k += 3) {
      const int base = g[k], R = g[k + 1], C = g[k + 2];
      for (int r = 0; r < R; r++) {
        const int v = base + r * C;
        double high = up[v];
        int last = v;
        for (int c = C - 1; c > 0 && one(v, v + c); c--) {
          high = max(high, double(up[v + c]));
          last = v + c;
          if (c == C - 1 && !one(v, v + 1)) break;
        }
        if (last == v) continue;
        up[v] = float(high);
        for (int u = v + C - 1; u >= last; u--) up[u] = float(high);
      }
    }
  }

  // The two faces of a sheet that hangs meet along its edge, where the cloth turns in to the lining. Thinned, the turn
  // is all there is to some of the cloth's triangles, which then lie corner for corner on the lining's, and the one
  // drawn last is the one seen: where the two meet, each goes a millimetre its own way.
  if (coarse) {
    std::unordered_map<int64_t, List<int>> met;
    for (int i = 0; i < N; i++) {
      const CoverMesh& c = cover[i];
      const Floats& pos = *c.pos;
      const auto place = [&](int k) { return static_cast<int64_t>(round(pos[k] * 1e5)) + (1 << 20); };
      for (int v = 0; v < int(c.loose.size()); v++) {
        if (!c.loose[v] || !marks[i].kept[v]) continue;
        List<int>& at = met[(place(v * 3) * (1 << 21) + place(v * 3 + 1)) * (1 << 21) + place(v * 3 + 2)];
        at.push_back(i), at.push_back(v);
      }
    }
    for (const auto& [key, at] : met)
      for (size_t a = 0; a < at.size(); a += 2)
        for (size_t b = 0; b < at.size(); b += 2) {
          if (at[a] == at[b]) continue;
          const Floats &n = look[at[a]].nor, &m = look[at[b]].nor;
          const int v = at[a + 1] * 3, u = at[b + 1] * 3;
          float& up = lift[at[a]][at[a + 1]];
          if (double(n[v]) * m[u] + double(n[v + 1]) * m[u + 1] + double(n[v + 2]) * m[u + 2] < 0) up = float(max(double(up), 0.001 * K));
        }
    // Nor are the two a finger apart any more, each thinned for itself: one keeps a fold the other lost, and the order
    // held in the thinning has its price and no more. A corner of either face that has the other nearer behind it than
    // a millimetre and a half, or in front of it, goes its own way until it is clear. (Each moves away from the other,
    // so what was clear stays clear.) A sheet is its faces and what is rolled round its edge: whatever lies on one of them.
    const double want = 0.0015 * K, most = 0.03 * K;
    List<int> sheet(N);
    std::iota(sheet.begin(), sheet.end(), 0);
    const std::function<int(int)> of = [&](int i) { return sheet[i] == i ? i : (sheet[i] = of(sheet[i])); };
    for (int i = 0; i < N; i++) for (int k = 0; k < int(cover[i].loose.size()) * TOUCH; k++) {
      const int t = covered.under[i].tri[k];
      if (t >= 0 && cover[i].loose[k / TOUCH] && cover[field.tri[t]].loose[field.tri[t + 1]]) { const int to = of(field.tri[t]); sheet[of(i)] = to; }
    }
    for (int i = 0; i < N; i++) {
      const CoverMesh& c = cover[i];
      const Floats &n = look[i].nor, &own = *c.pos;
      const List<uint8_t>& kept = marks[i].kept;
      Floats& up = lift[i];
      if (std::none_of(c.loose.begin(), c.loose.end(), [](uint8_t l) { return l; })) continue;
      for (int j = 0; j < N; j++) {
        if (j == i || of(j) != of(i)) continue;
        const Floats &q = *cover[j].pos, &m = look[j].nor, &lj = lift[j];
        const List<uint32_t>& ix = laid.idx[j];
        const List<uint8_t>& free = cover[j].loose;
        // the other face's triangles where they are now (it does not move while this one does), with the way across each
        struct Tri { double T[9]; double ux, uy, uz, wx, wy, wz, tx, ty, tz, tt, out; };
        List<Tri> tris;
        for (size_t t = 0; t < ix.size(); t += 3) {
          if (!free[ix[t]] || !free[ix[t + 1]] || !free[ix[t + 2]]) continue;
          Tri r;
          double* T = r.T;
          for (int e = 0; e < 9; e++) T[e] = q[ix[t + e / 3] * 3 + e % 3] + double(m[ix[t + e / 3] * 3 + e % 3]) * lj[ix[t + e / 3]];
          r.ux = T[3] - T[0], r.uy = T[4] - T[1], r.uz = T[5] - T[2], r.wx = T[6] - T[0], r.wy = T[7] - T[1], r.wz = T[8] - T[2];
          r.tx = r.uy * r.wz - r.uz * r.wy, r.ty = r.uz * r.wx - r.ux * r.wz, r.tz = r.ux * r.wy - r.uy * r.wx, r.tt = r.tx * r.tx + r.ty * r.ty + r.tz * r.tz;
          // the other face looks the other way (as its corners say, whichever way it is wound)
          r.out = 0;
          for (int e = 0; e < 3; e++) r.out += m[ix[t + e] * 3] * r.tx + m[ix[t + e] * 3 + 1] * r.ty + m[ix[t + e] * 3 + 2] * r.tz;
          if (!(r.tt < 1e-20)) tris.push_back(r);
        }
        for (int v = 0; v < int(kept.size()); v++) {
          if (!kept[v] || !c.loose[v]) continue;
          const double nx = n[v * 3], ny = n[v * 3 + 1], nz = n[v * 3 + 2], px = own[v * 3] + nx * up[v], py = own[v * 3 + 1] + ny * up[v], pz = own[v * 3 + 2] + nz * up[v];
          double need = 0;
          for (const Tri& r : tris) {
            const double facing = nx * r.tx + ny * r.ty + nz * r.tz;
            // where the line through the corner meets its plane, by how far that is in front
            if ((r.out < 0 ? -facing : facing) >= -0.2 * sqrt(r.tt)) continue;
            const double* T = r.T;
            const double s = ((T[0] - px) * r.tx + (T[1] - py) * r.ty + (T[2] - pz) * r.tz) / facing;
            if (s <= -want || s > most) continue;
            // (over the triangle: seen along the corner's own facing, or along the triangle's)
            for (const bool along : {true, false}) {
              const double d = along ? s : ((px - T[0]) * r.tx + (py - T[1]) * r.ty + (pz - T[2]) * r.tz) / r.tt;
              const double hx = px + (along ? nx * s : -r.tx * d) - T[0], hy = py + (along ? ny * s : -r.ty * d) - T[1], hz = pz + (along ? nz * s : -r.tz * d) - T[2];
              const double a = ((r.uy * hz - r.uz * hy) * r.tx + (r.uz * hx - r.ux * hz) * r.ty + (r.ux * hy - r.uy * hx) * r.tz) / r.tt, b = ((hy * r.wz - hz * r.wy) * r.tx + (hz * r.wx - hx * r.wz) * r.ty + (hx * r.wy - hy * r.wx) * r.tz) / r.tt;
              if (a >= -1e-3 && b >= -1e-3 && a + b <= 1.001) need = max(need, s + want);
            }
          }
          up[v] = float(up[v] + need);
        }
      }
    }
  }

  // the points a weld made lie on the limb's own: shaded as those are, and moved with them
  for (const auto& [i, s] : sewn)
    for (size_t k = 0; k < s->ring.size(); k++) {
      const int r = s->ring[k];
      for (int v : s->twins[k]) {
        lift[i][v] = lift[i][r];
        for (int e = 0; e < 3; e++) {
          look[i].nor[v * 3 + e] = look[i].nor[r * 3 + e];
          if (look[i].col) (*look[i].col)[v * 3 + e] = (*look[i].col)[r * 3 + e];
        }
      }
    }
  // the neck goes in under the head, and the two are not sewn: where they meet it takes its light from the head as that is now
  const auto find = [&](std::string_view key) { for (int i = 0; i < N; i++) if (used[i]->key == key) return i; return -1; };
  if (const int head = find("body_head"), neck = find("body_skin"); coarse && head >= 0 && neck >= 0) {
    const auto at = [&](int i) {
      Floats p = *cover[i].pos;
      for (size_t k = 0; k < p.size(); k++) p[k] = float(double(p[k]) + double(look[i].nor[k]) * lift[i][k / 3]);
      return p;
    };
    meetLight(at(neck), look[neck], marks[neck].kept, at(head), look[head], laid.idx[head], 0.02 * K);
  }
  laid.list = std::move(used);
  return laid;
}

/** The figure and each thing that is out. */
Laid Bake::lay(const List<GamePiece>& pieces) {
  if (!joints.empty() && (opts.triangles == 0 || opts.triangles >= HELD)) poses = swings(joints);
  List<const GamePiece*> all;
  for (const GamePiece& p : pieces) if ((opts.lines == Lines::Ink || !p.ink) && !p.geometry->index.empty() && !shown(p).empty()) all.push_back(&p);
  // with no budget of its own a thing is thinned by what may be lost, like the figure of level 0, or not at all
  const double each = opts.thing != 0 ? opts.thing : std::isfinite(opts.tolerance) ? 0 : INF;
  // the figure first, then each thing by its carry point: a thing is laid out by itself, to its own budget
  Named<List<const GamePiece*>> sets{{"", {}}};
  for (const GamePiece* p : all) sets[p->home ? Str() : p->thing].push_back(p);
  List<const GamePiece*> inside;
  for (const GamePiece* p : all) if (p->kept) inside.push_back(p);
  Laid laid;
  for (auto& [id, list] : sets) {
    Laid more = lay(std::move(list), id.empty() ? opts.triangles : each, each, id.empty() ? inside : List<const GamePiece*>(), !id.empty());
    if (id.empty()) { laid = std::move(more); continue; }
    const auto join = [](auto& to, auto& of) { to.insert(to.end(), std::make_move_iterator(of.begin()), std::make_move_iterator(of.end())); };
    join(laid.list, more.list), join(laid.idx, more.idx), join(laid.lift, more.lift), join(laid.look, more.look);
  }
  return laid;
}

GameData Bake::bake(const List<GamePiece>& pieces, const Laid& laid) {
  const int A = opts.atlas;
  // a tile as the full build has it, or with its hatching drawn lighter
  const auto tileData = [&](const DataTexture* map) -> const std::vector<uint8_t>* {
    if (opts.hatch < 1) if (const auto* lighter = hatched(map->name, max(0.0, opts.hatch))) return lighter;
    return &map->data;
  };
  int from = 0;
  List<const GamePiece*> all;
  for (const GamePiece& p : pieces) {
    if (p.thing.empty() || p.home) from += static_cast<int>(p.geometry->index.size() / 3);
    if ((opts.lines == Lines::Ink || !p.ink) && !p.geometry->index.empty() && !shown(p).empty()) all.push_back(&p);
  }
  List<Str> shapeNames;
  for (const GamePiece* p : all) for (const Morph& m : moves(*p)) if (!includes(shapeNames, m.name)) shapeNames.push_back(m.name);
  const int S = static_cast<int>(shapeNames.size());
  const bool close = opts.lod <= 1;

  const List<const GamePiece*>& used = laid.list;
  const List<List<uint32_t>>& thinned = laid.idx;
  const int N = static_cast<int>(used.size());

  // 3. the atlas. Sharp: every tile in a block of its own at the size the full build shows it,
  // each triangle moved into the block by whole repeats, and what glows or shines told apart
  constexpr double CAP = 1.5;
  struct Where { enum { None, Tile, Square, Plain } kind = None; Str key; int side = 0; };
  List<Where> where(N);
  AtlasInput input;
  Opt<SharpAtlas> sharp;
  if (opts.sharp) {
    for (int i = 0; i < N; i++) {
      const GamePiece& p = *used[i];
      const Material& m = *p.material;
      if (m.transparent) continue;
      const DataTexture* map = mapOf(p);
      if (map && map->data.empty()) map = nullptr;
      const bool lit = m.kind == "glow";
      if (!lit && map && p.sink->uniqueUV) {
        const int side = min(map->width, A / 2);
        const Str key = idOf(map);
        if (std::none_of(input.squares.begin(), input.squares.end(), [&](const auto& q) { return q.key == key; })) input.squares.push_back({{m.roughness, m.metalness}, key, &map->data, map->width, side});
        where[i] = {Where::Square, key, side};
      } else if (!lit && map) {
        const Str key = nameOf(map);
        auto t = std::find_if(input.tiles.begin(), input.tiles.end(), [&](const auto& q) { return q.key == key; });
        if (t == input.tiles.end()) t = input.tiles.insert(t, {{m.roughness, m.metalness}, key, tileData(map), map->width, 0, 0});
        const Floats& uv = p.geometry->uv;
        const List<uint32_t>& ix = thinned[i];
        for (size_t k = 0; k < ix.size(); k += 3) {
          const size_t a = size_t(ix[k]) * 2, b = size_t(ix[k + 1]) * 2, c = size_t(ix[k + 2]) * 2;
          const auto run = [&](int x) { const double u = uv[a + x], v = uv[b + x], w = uv[c + x]; return max(u, v, w) - min(u, v, w); };
          const double eu = run(0), ev = run(1);
          // a sliver across a seam runs over a dozen repeats, in the full build too: no block is made that long for it
          if (eu > CAP || ev > CAP) continue;
          t->extU = max(t->extU, eu);
          t->extV = max(t->extV, ev);
        }
        where[i] = {Where::Tile, key, 0};
      } else {
        // a lamp glows in its own colour, as bright as its material says
        Opt<V3> glow;
        Str key = text(m.roughness) + "|" + text(m.metalness) + "|";
        if (lit) {
          const Color c = m.emissive.clone().multiplyScalar(m.emissiveIntensity / GLOW).convertLinearToSRGB();
          glow = V3{c.r, c.g, c.b};
          char s[96];
          std::snprintf(s, sizeof s, "%.3f,%.3f,%.3f", c.r, c.g, c.b);
          key += s;
        }
        if (std::none_of(input.plains.begin(), input.plains.end(), [&](const auto& q) { return q.key == key; })) input.plains.push_back({{m.roughness, m.metalness}, key, glow});
        where[i] = {Where::Plain, key, 0};
      }
    }
    for (auto& t : input.tiles) t.extU += 0.02, t.extV += 0.02;
    sharp = sharpAtlas(input, A);
  }

  // Otherwise: bands of tiles shrunk to fit, then the face, the eye and a white patch
  const int G = A >= 1024 ? 4 : 2;
  const int F = faceSquare(A);
  const int E = static_cast<int>(round(A / 16.0));
  struct Tiled { const std::vector<uint8_t>* data; int size; double ext, area; };
  Named<Tiled> tiles;
  // the material each tile and each painted square was last seen on
  Named<const Material*> madeOf;
  const bool isReal = A >= 512 && std::any_of(used.begin(), used.end(), [](const GamePiece* p) { return p->material->roughnessMap != nullptr; });
  if (isReal) for (const GamePiece* p : used) if (mapOf(*p) && !p->material->transparent) madeOf[p->sink->uniqueUV ? idOf(mapOf(*p)) : nameOf(mapOf(*p))] = p->material.get();
  const auto tileOf = [&](const GamePiece& p) -> Str {
    const DataTexture* map = mapOf(p);
    if (!map || p.sink->uniqueUV || map->data.empty()) return {};
    const Str key = nameOf(map);
    if (!tiles.has(key)) tiles[key] = {tileData(map), map->width, 0, 0};
    return key;
  };
  if (!sharp) for (int i = 0; i < N; i++) {
    if (used[i]->material->transparent) continue;
    const Str key = tileOf(*used[i]);
    if (key.empty()) continue;
    Tiled& t = tiles[key];
    const Floats& uv = used[i]->geometry->uv;
    const List<uint32_t>& ix = thinned[i];
    for (size_t k = 0; k < ix.size(); k += 3) {
      const double a = uv[size_t(ix[k]) * 2], b = uv[size_t(ix[k + 1]) * 2], c = uv[size_t(ix[k + 2]) * 2];
      const double e = max(a, b, c) - min(a, b, c);
      if (e > t.ext) t.ext = e;
      t.area += e;
    }
  }
  // the tiles that cover most of the figure get a band; the rest go flat, in their tile's average grey
  Named<Tiled> byArea = tiles;
  std::stable_sort(byArea.begin(), byArea.end(), [](const auto& a, const auto& b) { return a.second.area > b.second.area; });
  double whole = 0;
  for (const auto& [key, t] : byArea) whole += t.area;
  List<Strip> strips;
  Named<double> flat;
  double sofar = 0;
  for (const auto& [key, t] : byArea) {
    if (strips.size() < 6 && sofar <= 0.93 * whole) strips.push_back({key, t.data, t.size, 0, 1 + min(1.5, t.ext) + 0.02});
    else {
      double sum = 0;
      for (size_t i = 0; i < t.data->size(); i += 4) sum += LIGHT()[(*t.data)[i]];
      flat[key] = sum / (double(t.data->size()) / 4);
    }
    sofar += t.area;
  }
  const int room = A - F - 3 * G;
  int across = 4;
  const auto deep = [&] { double s = 0; for (const Strip& b : strips) s = s + b.deep * (double(A) / across) + 2 * G; return s; };
  while (across < 96 && deep() > room) across++;
  const double r = sharp ? sharp->r : double(A) / across;
  GameData out;
  List<uint8_t>& px = out.atlas;
  if (sharp) px = std::move(sharp->px);
  else {
    // unused ground in a mid tone, so coarse mips do not pull the bands towards white
    px.assign(size_t(A) * A * 4, 200);
    for (size_t i = 3; i < px.size(); i += 4) px[i] = 255;
  }
  // (a band is a tile that lies on its side: the pixel of it at a row and column of the atlas)
  const auto along = [&](double x, int m) { const double t = x / r; return static_cast<int>(min(double(m - 1), floor((t - floor(t)) * m))); };
  int y = 0;
  if (!sharp) for (Strip& s : strips) {
    s.y = y + G;
    const int rows = static_cast<int>(ceil(s.deep * r)) + 2 * G;
    // the tile at the atlas's scale, turned so that the band runs along the tile's v
    const int m = static_cast<int>(max(2.0, round(r)));
    const List<uint8_t> small = shrunk(*s.data, s.size, m, true);
    for (int row = 0; row < rows && y + row < A; row++) {
      const int sx = along(row + 0.5 - G, m);  // the tile's u runs down the band
      for (int x = 0; x < A; x++) {
        const int sy = along(x + 0.5, m);
        const size_t o = (size_t(y + row) * A + x) * 4, q = size_t(sy * m + sx) * 3;
        for (int c = 0; c < 3; c++) px[o + c] = small[q + c];
      }
    }
    y += rows;
  }
  const auto stripOf = [&](const Str& key) -> const Strip* { for (const Strip& s : strips) if (s.key == key) return &s; return nullptr; };
  // a painted texture (face, eye) is copied into a square of its own, edges smeared into the gutter
  // (an atlas of a few pixels has no room for them: what lies outside it is left out)
  struct Placed { int x, y, side; };
  Named<Placed> squares;
  int sx0 = G;
  const auto square = [&](const GamePiece& p, int side) -> Placed {
    const DataTexture* map = mapOf(p);
    const Str key = idOf(map);
    if (const Placed* had = squares.find(key)) return *had;
    const Placed sq = squares[key] = {sx0, A - F - G, side};
    sx0 += side + 2 * G;
    const List<uint8_t> small = shrunk(map->data, map->width, side, false);
    for (int j = -G; j < side + G; j++)
      for (int i = -G; i < side + G; i++) {
        const int cj = min(side - 1, max(0, j)), ci = min(side - 1, max(0, i));
        const size_t o = (size_t(sq.y + j) * A + sq.x + i) * 4, q = size_t(cj * side + ci) * 3;
        if (o < px.size()) for (int c = 0; c < 3; c++) px[o + c] = small.empty() ? 0 : small[q + c];
      }
    return sq;
  };
  // the white patch for surfaces with no tile of their own: its place is fixed, right of the squares
  constexpr int WHITE = 16;
  const int wx = A - WHITE - 2 * G, wy = A - WHITE - 2 * G;
  if (!sharp) for (int j = 0; j < WHITE + 2 * G; j++) for (int i = 0; i < WHITE + 2 * G; i++) {
    const size_t o = (size_t(wy + j) * A + wx + i) * 4;
    if (o < px.size()) px[o] = px[o + 1] = px[o + 2] = 255;
  }
  const double whiteU = (wx + G + WHITE / 2.0) / A, whiteV = (wy + G + WHITE / 2.0) / A;

  // of a real surface: its relief and what it is made of, laid out as the atlas is
  const auto companions = [&] {
    List<uint8_t>&relief = out.relief.emplace(size_t(A) * A * 4), &stuff = out.stuff.emplace(size_t(A) * A * 4);
    for (size_t i = 0; i < relief.size(); i += 4) relief[i] = relief[i + 1] = 128, relief[i + 2] = relief[i + 3] = 255, stuff[i] = stuff[i + 3] = 255, stuff[i + 1] = 230;
    /** Normals (x, y halved about the middle and scaled) and roughness of a material at `m` pixels a side, or its one value where it has no picture. */
    struct Of { List<uint8_t> nor, orm; double bump, rough, metal; };
    const auto at = [&](const Material& mat, int m) -> Of {
      const auto small = [&](const Texture& t) { return t && !t->data.empty() ? shrunk(t->data, t->width, m, false) : List<uint8_t>(); };
      return {small(mat.normalMap), small(mat.roughnessMap), mat.normalScale.x, mat.roughness, mat.metalness};
    };
    const auto put = [&](size_t o, const Of& s, size_t q, bool turned) {
      if (o >= stuff.size()) return;
      if (!s.nor.empty()) {
        const double x = s.nor[q] - 127.5, y = s.nor[q + 1] - 127.5;
        // (in a band the tile lies on its side: along it runs the tile's v, and across it its u)
        relief[o] = byte(round(127.5 + s.bump * (turned ? -y : x)));
        relief[o + 1] = byte(round(127.5 + s.bump * (turned ? -x : y)));
        relief[o + 2] = s.nor[q + 2];
      }
      stuff[o + 1] = byte(round(s.rough * (s.orm.empty() ? 255 : s.orm[q + 1])));
      stuff[o + 2] = byte(round(s.metal * (s.orm.empty() ? 255 : s.orm[q + 2])));
    };
    const int m = static_cast<int>(max(2.0, round(r)));
    const auto wrap = [&](int v) { return ((v % m) + m) % m; };
    if (!sharp) for (const Strip& s : strips) {
      const Of from = at(*madeOf.at(s.key), m);
      const int rows = static_cast<int>(ceil(s.deep * r)) + 2 * G;
      for (int row = 0; row < rows && s.y - G + row < A; row++) {
        const int sx = along(row + 0.5 - G, m);
        for (int x = 0; x < A; x++) put((size_t(s.y - G + row) * A + x) * 4, from, size_t(along(x + 0.5, m) * m + sx) * 3, true);
      }
    }
    if (sharp) for (const auto& [key, q] : sharp->tile) {
      const Of from = at(*madeOf.at(key), m);
      for (int j = -8; j < q.h + 8; j++) for (int i = -8; i < q.w + 8; i++) put((size_t(q.y + j) * A + q.x + i) * 4, from, size_t(wrap(j) * m + wrap(i)) * 3, false);
    }
    const auto once = [&](const Str& key, int x, int y, int side) {
      const Of from = at(*madeOf.at(key), side);
      for (int j = -G; j < side + G; j++) for (int i = -G; i < side + G; i++) put((size_t(y + j) * A + x + i) * 4, from, size_t(min(side - 1, max(0, j)) * side + min(side - 1, max(0, i))) * 3, false);
    };
    if (sharp) for (const auto& [key, q] : sharp->square) once(key, q.x, q.y, q.w);
    else for (const auto& [key, q] : squares) once(key, q.x, q.y, q.side);
    if (sharp) for (const auto& p : input.plains) {
      const Rect& q = sharp->plain.at(p.key);
      for (int j = -8; j < q.h + 8; j++) for (int i = -8; i < q.w + 8; i++) {
        const size_t o = (size_t(q.y + j) * A + q.x + i) * 4;
        if (o < stuff.size()) stuff[o + 1] = byte(round(p.rough * 255)), stuff[o + 2] = byte(round(p.metal * 255));
      }
    }
  };

  // 4. weld
  const bool few = opts.bones == "few";
  Opt<std::array<Mitten, 2>> mitts;
  if (few && !joints.empty()) mitts = mittens(joints, K);
  Welded body, glass, faced;
  for (Welded* o : {&body, &glass, &faced}) o->moved.resize(S), o->turned.resize(S), o->tinted.resize(S);
  // (what the face shapes move is welded by itself: a shape is paid for by every vertex of the mesh it is on;
  // and a thing: no skin, and glass on it, there is none yet, would be drawn solid)
  Named<std::shared_ptr<Welded>> things;
  // which surface a vertex belongs to, for the ink lines: one is drawn where two meet, as between the
  // meshes of the full build. Skin and face are one; 128 marks what has its lines painted on already
  Named<int> surfaces;
  // (a channel that is to be one surface with its part's ground has the ground's number)
  const auto ground = [&](const Str& key) -> Str {
    const size_t cut = key.find('_');
    const Str slot = key.substr(0, cut + 1);
    const List<Str>* one = opts.oneSurface.find(key.substr(0, cut));
    if (!one || !includes(*one, key.substr(cut + 1))) return key;
    for (const GamePiece* p : used) if (p->key == slot + "main") return p->key;
    for (const GamePiece* p : used) if (startsWith(p->key, slot)) return p->key;
    return key;
  };
  const auto surface = [&](const Str& key) {
    const Str name = key == "body_head" ? Str("body_skin") : ground(key);
    if (!surfaces.has(name)) { const int id = static_cast<int>(surfaces.size()) % 126; surfaces[name] = id; }
    return surfaces.at(name) + (key == "body_head" || key == "body_ear" || key == "body_earIn" || key == "hair_main" ? 128 : 0);
  };
  const int blink = static_cast<int>(std::find(shapeNames.begin(), shapeNames.end(), "blink") - shapeNames.begin());
  for (int i = 0; i < N; i++) {
    const GamePiece& p = *used[i];
    const Material& mat = *p.material;
    const List<uint32_t>& ix = thinned[i];
    if (ix.empty()) continue;
    const Floats &pos = p.geometry->position, &uv = p.geometry->uv, &sw = p.geometry->skinWeight, &facing = laid.look[i].nor, &lift = laid.lift[i];
    const std::vector<uint16_t>& si = p.geometry->skinIndex;
    const Floats* col = laid.look[i].col ? &*laid.look[i].col : nullptr;
    List<const Floats*> own(S), turn(S), hue(S);
    for (int k = 0; k < S; k++) if (const Morph* m = named(moves(p), shapeNames[k])) {
      own[k] = &m->position;
      if (close && !m->normal.empty()) turn[k] = &m->normal;
      if (close && !m->color.empty()) hue[k] = &m->color;
    }
    // a lid of a few triangles sags onto the ball where it shuts: the eyeball of a thinned build draws back as it does
    const int back = opts.triangles > 0 && p.key == "body_eye" && blink < S ? blink : -1;
    const V3 tint{mat.color.r, mat.color.g, mat.color.b};
    const bool mine = !p.thing.empty() && !p.home;
    if (mine && !things.has(p.thing)) things[p.thing] = std::make_shared<Welded>(), things[p.thing]->moved.resize(S);
    const bool isGlass = mat.transparent && !mine;
    const int inkId = isGlass ? 0 : surface(p.key);
    const bool neck = p.key == "body_skin";
    Welded& o = mine ? *things[p.thing] : isGlass ? glass : S && !moves(p).empty() ? faced : body;
    const bool shapes = &o != &body;
    const int first = o.count();
    std::unordered_map<int64_t, int> atRest, atBend;
    atRest.reserve(ix.size() / 3);
    const auto ofNeck = [&](uint32_t v) { double w = 0; for (int b = 0; b < 4; b++) w += si[v * 4 + b] == Head || si[v * 4 + b] == Neck ? sw[v * 4 + b] : 0; return w; };
    const Where at2 = sharp && !isGlass ? where[i] : Where();
    const Rect* block = at2.kind == Where::Tile ? &sharp->tile.at(at2.key) : at2.kind == Where::Square ? &sharp->square.at(at2.key) : at2.kind == Where::Plain ? &sharp->plain.at(at2.key) : nullptr;
    const Str stripKey = isGlass || sharp ? Str() : tileOf(p);
    const Strip* strip = stripKey.empty() ? nullptr : stripOf(stripKey);
    // metal is darker than its colour where nothing bright is mirrored in it; this build has one matte material
    const double grey = sharp ? 1 : (!stripKey.empty() && !strip ? flat.at(stripKey) : 1) * (isReal && strip ? 1 : 1 - 0.4 * mat.metalness);
    Opt<Placed> sq;
    if (!sharp && !isGlass && p.sink->uniqueUV && mapOf(p) && !mapOf(p)->data.empty()) sq = square(p, p.key == "body_head" ? F : E);
    const bool tiled = at2.kind == Where::Tile;
    for (size_t k = 0; k < ix.size(); k += 3) {
      // a triangle sits in the band from the tile line under its lowest corner; in a block, both ways
      const auto lowest = [&](int x) { return static_cast<int>(floor(min(double(uv[size_t(ix[k]) * 2 + x]), double(uv[size_t(ix[k + 1]) * 2 + x]), double(uv[size_t(ix[k + 2]) * 2 + x])) + 1e-6)); };
      const int shift = strip || tiled ? lowest(0) : 0, down = tiled ? lowest(1) : 0;
      // nor are hollows drawn on the neck: its bends into the head and the shoulders are no creases. (A whole triangle or none of it: a surface's number cannot run from one to another across it)
      const bool bend = neck && min(ofNeck(ix[k]), ofNeck(ix[k + 1]), ofNeck(ix[k + 2])) > 0.08;
      for (int c = 0; c < 3; c++) {
        const uint32_t v = ix[k + c];
        const int64_t across = v * int64_t(64) + ((shift % 64) + 64) % 64, key = tiled ? across * 64 + ((down % 64) + 64) % 64 : across;
        const auto [had, fresh] = (bend ? atBend : atRest).try_emplace(key, o.count());
        o.idx.push_back(had->second);
        if (!fresh) continue;
        const double up = lift[v];
        for (int q = 0; q < 3; q++) o.pos.push_back(float(pos[v * 3 + q] + facing[v * 3 + q] * up)), o.nor.push_back(facing[v * 3 + q]);
        if (shapes) for (int s = 0; s < S; s++) for (int q = 0; q < 3; q++) o.moved[s].push_back(own[s] ? (*own[s])[v * 3 + q] : q == 2 && s == back ? float(-0.0022 * K) : 0);
        if (&o == &faced && close) for (int s = 0; s < S; s++) for (int q = 0; q < 3; q++) {
          o.turned[s].push_back(turn[s] ? (*turn[s])[v * 3 + q] : 0);
          o.tinted[s].push_back(hue[s] ? float((*hue[s])[v * 3 + q] * tint[q] * grey) : 0);
        }
        for (int q = 0; q < 3; q++) o.col.push_back(step((col ? double((*col)[v * 3 + q]) : 1.0) * tint[q] * grey));
        if (isGlass) o.col.push_back(step(mat.opacity));
        if (!mine) hang(o.si, o.sw, pos, si, sw, v, few, mitts);
        if (isGlass) continue;
        o.ink.push_back(static_cast<uint8_t>(bend ? inkId + 128 : inkId));
        const double u = uv[size_t(v) * 2], w = uv[size_t(v) * 2 + 1];
        const auto spot = [&](double x, double y) { o.uv.push_back(float(x)), o.uv.push_back(float(y)); };
        if (block && tiled) spot((block->x + min(block->w - 0.5, (u - shift) * r)) / A, (block->y + min(block->h - 0.5, (w - down) * r)) / A);
        else if (block && at2.kind == Where::Square) spot((block->x + u * at2.side) / A, (block->y + w * at2.side) / A);
        else if (block) spot((block->x + block->w / 2.0) / A, (block->y + block->h / 2.0) / A);
        else if (strip) spot(w * r / A, (strip->y + min(strip->deep - 0.01, u - shift) * r) / A);
        else if (sq) spot((sq->x + u * sq->side) / A, (sq->y + w * sq->side) / A);
        else spot(whiteU, whiteV);
      }
    }
    // (a piece is welded in one go: its vertices are one run)
    if (opts.channels) {
      if (!o.channels) o.channels.emplace();
      if (!o.channels->has(p.key)) (*o.channels)[p.key] = {{}, tint, grey};
      List<int>& at = (*o.channels)[p.key].at;
      at.push_back(first), at.push_back(o.count() - first);
    }
  }

  const auto arrays = [&](Welded& o, bool textured) {
    GameArrays a;
    a.position = std::move(o.pos), a.normal = std::move(o.nor), a.color = std::move(o.col), a.skinIndex = std::move(o.si), a.skinWeight = std::move(o.sw), a.index = std::move(o.idx);
    if (textured) a.uv = std::move(o.uv), a.inkId = std::move(o.ink);
    // a shape that moves nothing of this mesh is left out
    const auto some = [&](List<Floats>& of, Opt<Named<Floats>>& to) {
      for (size_t k = 0; k < of.size(); k++) if (std::any_of(of[k].begin(), of[k].end(), [](float x) { return x != 0; })) { if (!to) to.emplace(); to->emplace_back(shapeNames[k], std::move(of[k])); }
    };
    some(o.moved, a.shapes), some(o.turned, a.turns), some(o.tinted, a.tints);
    a.channels = std::move(o.channels);
    return a;
  };
  // (the squares are laid as the pieces that have them are welded)
  if (isReal) companions();
  out.K = K;
  out.opaque = arrays(body, true);
  if (!glass.idx.empty()) out.glass = arrays(glass, false);
  if (!faced.idx.empty()) out.face = arrays(faced, true);
  int count = 0;
  for (auto& [id, o] : things) {
    if (o->idx.empty()) continue;
    if (!out.things) out.things.emplace();
    out.things->push_back({id, arrays(*o, true)});
    count += out.things->back().arrays.triangles();
  }
  out.side = A;
  if (sharp) out.sharp = true, out.made = std::move(sharp->made), out.glow = std::move(sharp->glow), out.small = sharp->side;
  // (of blocks, that of the dullest thing without a picture that neither shines nor is metal)
  if (!sharp) out.white = V2{whiteU, whiteV};
  else {
    const AtlasInput::Plain* dull = nullptr;
    for (const auto& p : input.plains) if (p.metal == 0 && !p.glow && (!dull || p.rough > dull->rough)) dull = &p;
    if (dull) { const Rect& q = sharp->plain.at(dull->key); out.white = V2{(q.x + q.w / 2.0) / A, (q.y + q.h / 2.0) / A}; }
  }
  if (surfaces.has("body_skin")) out.skin = surfaces.at("body_skin");
  out.stats = {out.opaque.triangles() + (out.glass ? out.glass->triangles() : 0) + (out.face ? out.face->triangles() : 0), from, laid.hidden, laid.worst, static_cast<int>(round(r)), {}};
  if (out.things) out.stats.things = count;
  return out;
}

/** The settings of the whole figure's build an `only: "arms"` is cut from. */
GameSettings whole(GameSettings s) {
  // (a cut goes through triangles and is closed with more: room is left for them)
  s.only = "all", s.face = false, s.triangles = floor(s.triangles * 0.96);
  return s;
}
}  // namespace

/** For `bones: "few"`: the bone that takes over each bone's vertices, and which hand's ring or little finger a bone is of (1 left, 2 right; 0 neither). */
struct Few { std::array<Bone, BONE_COUNT> fewer; std::array<uint8_t, BONE_COUNT> mitten; };
static const Few& FEW() {
  static const Few few = [] {
    Few f;
    for (Bone b : BONES()) f.fewer[b] = b, f.mitten[b] = 0;
    for (const bool left : {true, false}) for (Finger x : FINGERS) for (Phalanx p : PHALANGES) {
      const bool small = x == Finger::Ring || x == Finger::Little;
      const Bone b = fingerBone(left, x, p);
      f.fewer[b] = fingerBone(left, small ? Finger::Middle : x, p == Phalanx::Distal ? Phalanx::Intermediate : p);
      if (small) f.mitten[b] = left ? 1 : 2;
    }
    return f;
  }();
  return few;
}
std::array<Mitten, 2> mittens(const Doubles& joints, double K) {
  const auto of = [&](Bone hand, Bone prox, Bone mid) {
    const V3 at{joints[prox * 3], joints[prox * 3 + 1], joints[prox * 3 + 2]}, d{joints[mid * 3] - at[0], joints[mid * 3 + 1] - at[1], joints[mid * 3 + 2] - at[2]};
    const double len = either(hyp(d[0], d[1], d[2]), 1);
    return Mitten{hand, prox, mid, at, {d[0] / len, d[1] / len, d[2] / len}, len, 0.0088 * K};
  };
  return {of(LeftHand, LeftMiddleProximal, LeftMiddleIntermediate), of(RightHand, RightMiddleProximal, RightMiddleIntermediate)};
}
void hang(List<uint8_t>& ats, List<uint8_t>& much, const Floats& pos, const List<uint16_t>& si, const Floats& sw, uint32_t v, bool few, const Opt<std::array<Mitten, 2>>& mitts) {
  const auto& [FEWER, MITTEN] = FEW();
  std::array<float, BONE_COUNT> weight{};
  std::array<int, 4> bone{}, share{};
  double sum = 0;
  const int mit = mitts ? max(max(int(MITTEN[si[v * 4]]), int(MITTEN[si[v * 4 + 1]])), max(int(MITTEN[si[v * 4 + 2]]), int(MITTEN[si[v * 4 + 3]]))) : 0;
  if (mit) {
    // (of a ring or a little finger: what its own bones had goes to the middle finger's and the hand, by where it lies along the middle finger)
    const Mitten& m = (*mitts)[mit - 1];
    const double x = (pos[v * 3] - m.at[0]) * m.dir[0] + (pos[v * 3 + 1] - m.at[1]) * m.dir[1] + (pos[v * 3 + 2] - m.at[2]) * m.dir[2];
    const double wp = smoothstep(-0.95 * m.r, 0.45 * m.r, x), wi = smoothstep(m.len - 0.7 * m.r, m.len + 0.7 * m.r, x);
    const Bone to[] = {m.hand, m.prox, m.mid};
    const double part[] = {1 - wp, wp * (1 - wi), wp * wi};
    List<int> bones;
    const auto add = [&](int bone, double w) {
      if (w <= 0) return;
      if (weight[bone] == 0) bones.push_back(bone);
      weight[bone] = float(weight[bone] + w);
    };
    for (int b = 0; b < 4; b++) {
      if (MITTEN[si[v * 4 + b]]) for (int s = 0; s < 3; s++) add(to[s], sw[v * 4 + b] * part[s]);
      else add(FEWER[si[v * 4 + b]], sw[v * 4 + b]);
    }
    // the four that carry most of it
    std::stable_sort(bones.begin(), bones.end(), [&](int a, int b) { return weight[a] > weight[b]; });
    for (size_t b = 4; b < bones.size(); b++) weight[bones[b]] = 0;
    for (size_t b = 0; b < 4; b++) bone[b] = bones[b < bones.size() ? b : 0], sum += b < bones.size() ? weight[bones[b]] : 0;
  } else for (int b = 0; b < 4; b++) {
    bone[b] = few ? int(FEWER[si[v * 4 + b]]) : int(si[v * 4 + b]);
    weight[bone[b]] = float(double(weight[bone[b]]) + sw[v * 4 + b]);
    sum += sw[v * 4 + b];
  }
  int left = 255, most = 0;
  for (int b = 0; b < 4; b++) {
    const int w = static_cast<int>(floor(weight[bone[b]] / either(sum, 1) * 255));
    weight[bone[b]] = 0;
    share[b] = w;
    left -= w;
    if (w > share[most]) most = b;
  }
  share[most] += left;
  for (int b = 0; b < 4; b++) ats.push_back(static_cast<uint8_t>(share[b] ? bone[b] : 0)), much.push_back(static_cast<uint8_t>(share[b]));
}

/** The point of a triangle nearest to `p`, as three.js has it. */
static Vec3 nearestOn(const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& p) {
  const Vec3 ab = b - a, ac = c - a, ap = p - a;
  const double d1 = ab.dot(ap), d2 = ac.dot(ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const Vec3 bp = p - b;
  const double d3 = ab.dot(bp), d4 = ac.dot(bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const double vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0 && d1 - d3 > 0) return Vec3(a).addScaledVector(ab, d1 / (d1 - d3));
  const Vec3 cp = p - c;
  const double d5 = ab.dot(cp), d6 = ac.dot(cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const double vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return Vec3(a).addScaledVector(ac, d2 / (d2 - d6));
  const double va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return Vec3(b).addScaledVector(c - b, (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const double denom = 1 / (va + vb + vc);
  return Vec3(a).addScaledVector(ab, vb * denom).addScaledVector(ac, vc * denom);
}

void meetLight(const Floats& P, Spread& a, const List<uint8_t>& kept, const Floats& Q, const Spread& b, const List<uint32_t>& idx, double near) {
  const auto corner = [](const Floats& f, int v) { return Vec3(f[v * 3], f[v * 3 + 1], f[v * 3 + 2]); };
  double low = INF;
  for (const int v : idx) low = min(low, double(Q[v * 3 + 1]));
  for (int v = 0; v < int(kept.size()); v++) {
    if (!kept[v] || P[v * 3 + 1] < low - near) continue;
    const Vec3 p = corner(P, v);
    double best = near * near;
    int at = -1;
    bool inside = false;
    Vec3 w;
    for (size_t k = 0; k < idx.size(); k += 3) {
      const Vec3 A = corner(Q, idx[k]), B = corner(Q, idx[k + 1]), C = corner(Q, idx[k + 2]), q = nearestOn(A, B, C, p);
      const double d = q.distanceToSquared(p);
      if (!(d < best)) continue;
      // where in the triangle that is
      const Vec3 v0 = C - A, v1 = B - A, v2 = q - A;
      const double d00 = v0.dot(v0), d01 = v0.dot(v1), d02 = v0.dot(v2), d11 = v1.dot(v1), d12 = v1.dot(v2), denom = d00 * d11 - d01 * d01;
      if (denom == 0) continue;
      const double inv = 1 / denom, u = (d11 * d02 - d01 * d12) * inv, t = (d00 * d12 - d01 * d02) * inv;
      best = d, at = int(k), w = Vec3(1 - u - t, t, u);
      Vec3 n = (C - B).cross(A - B);
      const double l = n.dot(n);
      n = l > 0 ? n.multiplyScalar(1 / sqrt(l)) : Vec3();
      inside = n.dot(q - p) > 0;
    }
    if (at < 0) continue;
    const auto of = [&](const Floats& from, int e) { return from[idx[at] * 3 + e] * w.x + from[idx[at + 1] * 3 + e] * w.y + from[idx[at + 2] * 3 + e] * w.z; };
    const Vec3 n = Vec3(of(b.nor, 0), of(b.nor, 1), of(b.nor, 2)).normalize();
    // (the edge of the jaw stays an edge)
    const double k = (1 - smoothstep(0.3 * near, near, sqrt(best))) * smoothstep(0.64, 0.88, n.x * a.nor[v * 3] + n.y * a.nor[v * 3 + 1] + n.z * a.nor[v * 3 + 2]);
    if (k <= 0) continue;
    // (and the shade, but no darker from what is under this one, where nobody sees it)
    if (a.col && b.col && (inside || of(*b.col, 1) > (*a.col)[v * 3 + 1]))
      for (int e = 0; e < 3; e++) (*a.col)[v * 3 + e] = float(lerp((*a.col)[v * 3 + e], of(*b.col, e), k));
    const Vec3 q = corner(a.nor, v).lerp(n, k).normalize();
    a.nor[v * 3] = float(q.x), a.nor[v * 3 + 1] = float(q.y), a.nor[v * 3 + 2] = float(q.z);
  }
}

Spread spread(const Floats* col, const Floats& nor, const Floats& pos, const List<int>& grids, const List<uint8_t>& kept, const List<uint8_t>& seen, const List<uint8_t>& down) {
  Spread out;
  if (col) out.col = *col;
  out.nor = nor;
  Doubles tall;
  struct Boxed { int u; double w, light; };
  List<Boxed> box;
  const auto light = [&](int u) { return double((*col)[u * 3]) + (*col)[u * 3 + 1] + (*col)[u * 3 + 2]; };
  const auto apart = [&](int a, int b) { return hyp(double(pos[a * 3]) - pos[b * 3], double(pos[a * 3 + 1]) - pos[b * 3 + 1], double(pos[a * 3 + 2]) - pos[b * 3 + 2]); };
  using Span = std::array<int, 3>;
  for (size_t g = 0; g < grids.size(); g += 3) {
    const int base = grids[g], R = grids[g + 1], C = grids[g + 2];
    // per kept row or column: the first and last of the ones it stands for
    const auto spans = [](int n, const auto& has) {
      List<int> at;
      for (int i = 0; i < n; i++) if (has(i)) at.push_back(i);
      List<Span> s;
      for (size_t k = 0; k < at.size(); k++) s.push_back({at[k], k ? (at[k - 1] + at[k] + 1) / 2 : 0, k + 1 < at.size() ? (at[k] + at[k + 1]) / 2 : n - 1});
      return s;
    };
    const List<Span> rows = spans(R, [&](int r) { for (int c = 0; c < C; c++) if (kept[base + r * C + c]) return true; return false; });
    const List<Span> cols = spans(C, [&](int c) { for (int r = 0; r < R; r++) if (kept[base + r * C + c]) return true; return false; });
    if (int(rows.size()) == R && int(cols.size()) == C) continue;
    // a ring's last column lies on its first: the two are one line, and stand for what is either side of it
    bool ring = C > 3 && cols.size() > 2 && int(cols.size()) < C;
    for (int r = 0; r < R && ring; r++) if (apart(base + r * C, base + r * C + C - 1) > 1e-6) ring = false;
    List<Span> round = cols;
    if (ring) round.front()[1] = cols.back()[1] - (C - 1), round.back()[2] = cols.front()[2] + C - 1;
    const auto turn = [&](int j) { return ring ? ((j % (C - 1)) + C - 1) % (C - 1) : j; };
    const auto before = [&](int q) { return q ? q - 1 : ring ? C - 2 : 0; };
    const auto after = [&](int q) { return q < C - 1 ? q + 1 : ring ? 1 : q; };
    // nor does the line beside what lies face down: there the surface turns under, and faces neither way
    const auto under = [&](int i, int q) { return down[base + i * C + q] || down[base + i * C + before(q)] || down[base + i * C + after(q)]; };
    for (const auto& [r, r0, r1] : rows)
      for (size_t k = 0; k < cols.size(); k++) {
        const auto& [c, c0, c1] = cols[k];
        const int n0 = round[k][1], n1 = round[k][2];
        const int v = base + r * C + c;
        if (!kept[v]) continue;
        double x = 0, y = 0, z = 0, all = 0;
        int count = 0;
        tall.clear();
        for (int i = r0; i <= r1; i++) {
          const double t = apart(base + max(0, i - 1) * C + c, base + min(R - 1, i + 1) * C + c) + 1e-9;
          tall.push_back(t);
          for (int j = n0; j <= n1; j++) {
            const int q = turn(j), u = base + i * C + q;
            // each by the cloth it stands for: as wide as from the column before it to the one after
            const double w = n0 == n1 ? t : t * (apart(base + i * C + before(q), base + i * C + after(q)) + 1e-9);
            all += w;
            count++;
            if (!seen[u] || (n0 < n1 && under(i, q))) continue;
            x += nor[u * 3] * w;
            y += nor[u * 3 + 1] * w;
            z += nor[u * 3 + 2] * w;
          }
        }
        const double l = hyp(x, y, z);
        if (l > (0.2 * all) / count) out.nor[v * 3] = float(x / l), out.nor[v * 3 + 1] = float(y / l), out.nor[v * 3 + 2] = float(z / l);
        if (!col) continue;
        box.clear();
        double whole = 0;
        for (int i = r0; i <= r1; i++) for (int j = c0; j <= c1; j++) {
          const int u = base + i * C + j;
          if (!seen[u]) continue;
          const double w = tall[i - r0] * (apart(base + r * C + max(0, j - 1), base + r * C + min(C - 1, j + 1)) + 1e-9);
          box.push_back({u, w, light(u)});
          whole += w;
        }
        if (box.size() < 3) continue;
        std::stable_sort(box.begin(), box.end(), [](const Boxed& p, const Boxed& q) { return p.light < q.light; });
        int u = box[0].u;
        double sum = 0;
        for (const Boxed& b : box) {
          u = b.u;
          if ((sum += b.w) >= whole / 2) break;
        }
        for (int e = 0; e < 3; e++) (*out.col)[v * 3 + e] = (*col)[u * 3 + e];
      }
    // a loop's last row lies on its first: one line as well, and with two facings it comes open when it is moved along them
    bool loop = R > 3 && int(rows.size()) < R;
    for (int c = 0; c < C && loop; c++) if (apart(base + c, base + (R - 1) * C + c) > 1e-6) loop = false;
    for (int c = 0; c < C && loop; c++) {
      const int a = (base + c) * 3, b = (base + (R - 1) * C + c) * 3;
      const double x = double(out.nor[a]) + out.nor[b], y = double(out.nor[a + 1]) + out.nor[b + 1], z = double(out.nor[a + 2]) + out.nor[b + 2], l = hyp(x, y, z);
      if (l > 0.2) for (int o : {a, b}) out.nor[o] = float(x / l), out.nor[o + 1] = float(y / l), out.nor[o + 2] = float(z / l);
    }
  }
  return out;
}

const List<Swing>& SWINGS() {
  static const List<Swing> all = [] {
    const Swing stride{
      {LeftUpperLeg, -105, 0, 0}, {LeftLowerLeg, 110, 0, 0}, {LeftFoot, -15, 0, 0}, {RightUpperLeg, 30, 0, 0}, {RightLowerLeg, 125, 0, 0}, {RightFoot, 35, 0, 0},
      {LeftUpperArm, 55, 0, -75}, {LeftLowerArm, 0, -100, 0}, {RightUpperArm, -60, 0, 75}, {RightLowerArm, 0, 110, 0}, {Spine, 10, -10, 0}, {Chest, 0, -12, 0}, {Head, 0, 12, 0},
    };
    Swing other;
    for (const auto& [b, x, y, z] : stride) other.push_back({mirrorBone(b), x, -y, -z});
    return List<Swing>{
      stride,
      other,
      {
        {LeftUpperLeg, -95, 0, 12}, {RightUpperLeg, -95, 0, -12}, {LeftLowerLeg, 110, 0, 0}, {RightLowerLeg, 110, 0, 0}, {LeftFoot, -20, 0, 0}, {RightFoot, -20, 0, 0},
        {Spine, 20, 0, 0}, {Chest, 15, 0, 0}, {Neck, -15, 0, 0}, {LeftUpperArm, -50, 0, -60}, {RightUpperArm, -50, 0, 60}, {LeftLowerArm, 0, -60, 0}, {RightLowerArm, 0, 60, 0},
      },
      {
        {LeftShoulder, 0, 0, 15}, {LeftUpperArm, 0, 0, 65}, {LeftLowerArm, 0, -20, 0}, {LeftHand, 0, 0, -35}, {RightUpperArm, 0, 60, 10}, {RightLowerArm, 0, 40, 0}, {RightHand, 0, 35, 0},
        {Spine, -10, 0, -12}, {Chest, 0, 30, 0}, {Neck, 0, -15, 0}, {Head, 15, -45, 0}, {LeftUpperLeg, 0, 0, 22}, {RightUpperLeg, -15, 0, -22}, {RightLowerLeg, 20, 0, 0},
      },
    };
  }();
  return all;
}

List<Floats> swings(const Doubles& joints) {
  constexpr double RAD = PI / 180;
  List<Floats> all;
  for (const Swing& pose : SWINGS()) {
    std::array<Opt<Quat>, BONE_COUNT> turns;
    for (const auto& [bone, x, y, z] : pose) turns[bone] = Quat().setFromEuler(Euler(x * RAD, y * RAD, z * RAD));
    // the shoulder's own bones go with their arm
    for (const auto& [cap, half, arm] : TURN_BONES) if (turns[arm]) {
      Quat c, h;
      armTurn(*turns[arm], arm == RightUpperArm, c, h);
      turns[cap] = c, turns[half] = h;
    }
    List<Mat4> world;
    Floats out(BONE_COUNT * 12);
    for (Bone b : BONES()) {
      const Bone parent = parentOf(b);
      Mat4 w = parent == NO_BONE ? Mat4() : world[parent];
      if (turns[b]) {
        const double x = joints[b * 3], y = joints[b * 3 + 1], z = joints[b * 3 + 2];
        w.multiply(Mat4().makeTranslation(x, y, z)).multiply(Mat4().makeRotationFromQuaternion(*turns[b])).multiply(Mat4().makeTranslation(-x, -y, -z));
      }
      world.push_back(w);
      for (int i = 0; i < 3; i++) for (int j = 0; j < 4; j++) out[b * 12 + i * 4 + j] = float(w.elements[j * 4 + i]);
    }
    all.push_back(std::move(out));
  }
  return all;
}

Floats swung(const Floats& pos, const List<uint16_t>& si, const Floats& sw, const Floats& bones) {
  Floats out(pos.size(), 0);
  for (size_t v = 0; v < pos.size() / 3; v++) {
    const double x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    double all = 0;
    for (int k = 0; k < 4; k++) {
      const double w = sw[v * 4 + k];
      const float* m = bones.data() + si[v * 4 + k] * 12;
      if (w == 0) continue;
      all += w;
      for (int i = 0; i < 3; i++) out[v * 3 + i] = float(out[v * 3 + i] + w * (m[i * 4] * x + m[i * 4 + 1] * y + m[i * 4 + 2] * z + m[i * 4 + 3]));
    }
    // (weights that do not come to one whole: the rest stays where it is)
    out[v * 3] = float(out[v * 3] + (1 - all) * x);
    out[v * 3 + 1] = float(out[v * 3 + 1] + (1 - all) * y);
    out[v * 3 + 2] = float(out[v * 3 + 2] + (1 - all) * z);
  }
  return out;
}

struct Bakes::Own {
  const double K;
  const Doubles joints;
  List<std::shared_ptr<Found>> known;
  /** What was laid out for a level, and the painted faces it was thinned by. */
  struct Kept { GameSettings set; List<Texture> faces; Laid laid; };
  std::deque<Kept> levels;
  std::unique_ptr<Bakes> arms;
};
Bakes::Bakes(List<GamePiece> given, double K, Doubles joints) : pieces(std::move(given)), own(new Own{K, std::move(joints), {}, {}, nullptr}) {}
Bakes::~Bakes() = default;
void Bakes::paint() { own->arms = nullptr; }

GameData Bakes::at(const GameSettings& set) {
  auto& [K, joints, known, levels, arms] = *own;
  if (set.only == "arms" && !joints.empty()) {
    if (!arms) arms = std::make_unique<Bakes>(armPieces(pieces, joints), K, joints);
    return closeArms(arms->at(whole(set)), joints);
  }
  Bake bake{K, set, joints, known, {}, {}, {}};
  List<Texture> faces;
  for (const GamePiece& p : pieces) if (p.key == "body_head" || p.key == "body_eye") faces.push_back(p.material->map);
  auto kept = std::find_if(levels.begin(), levels.end(), [&](const Own::Kept& k) { return k.set == set && k.faces == faces; });
  if (kept == levels.end()) std::erase_if(levels, [&](const Own::Kept& k) { return k.set == set; }), levels.push_back({set, faces, bake.lay(pieces)}), kept = levels.end() - 1;
  return bake.bake(pieces, kept->laid);
}

}  // namespace fx::game
