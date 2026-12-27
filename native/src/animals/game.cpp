#include "game.h"

#include <deque>
#include <unordered_map>

#include "../game/atlas.h"
#include "../game/simplify.h"
#include "thin.h"

namespace fx::animals {

using namespace game;

namespace {
/** Triangles in all (0: as many as it takes), pixels of the picture and those of the coat on it. */
struct Set { double triangles; int atlas, coat; };
constexpr Set LEVELS[] = {{0, 2048, 1024}, {8000, 1024, 512}, {4000, 512, 256}, {2000, 256, 128}};
/** How finely the animal is drawn that levels 1 to 3 are made of. */
constexpr double DRAWN = 0.5;
/** An animal lower than this, in metres, is made with so much of the triangles; and how much of them all are the locks' of its coat, and those of hooves, eyes, teeth and what it wears. The skin has the rest. */
constexpr double SMALL = 0.5, FEWER = 0.25, LOCKS = 0.28, SOLID = 0.22;
/** How far a whole step from black to white counts, metres on something 1.75 m tall: a quill is light at its tip alone. */
constexpr double PAINT = 0.06;
/** One piece grows out of another when it begins where that ends, to this many metres. */
constexpr double NEAR = 1e-4;
/** A grid of the coat with so many points is no lock but an ear, a lid or a bill. */
constexpr double LARGE = 64;
/** A surface that is no grid (a wing) is thinned as the skin is from so many triangles on; under that it is a thing by itself, and stays or goes. All of them have at most so much of the triangles, and what costs less than so many metres on something 1.75 m tall goes in any case; a step from black to white counts as so many. */
constexpr int SHEET = 64;
constexpr double SHEETS = 0.2, FLAT = 0.002, PANES = 0.1;
/** Strands that would take so much of what hooves and eyes have, as simple as they get, are thinned with the locks (silk, suckers, the veins of a wing). */
constexpr double STRANDS = 0.25;
/** How much of a claw is out of the skin that had to be drawn back into it. */
constexpr double OUT = 0.7;
/** How much wider a lock may be drawn that stands for more than itself. */
constexpr double WIDER = 2;
/** The longest a triangle may run over a tile, in repeats: what is longer is a sliver across a seam. */
constexpr double CAP = 1.5;
/** Lines finer than a pixel from where these levels are seen. */
bool fine(const Str& name) { return name == "whisker" || name == "whiskers"; }
/** What stands in the skin of a toe or a jaw. */
bool stands(const Str& name) { return name == "claw" || name == "tooth"; }
/** What lies on the white of an eye. */
/** What counts as dull, by its roughness. */
constexpr double DULL = 0.6;
bool ofEye(const Str& name) { return name == "iris" || name == "pupil" || name == "glint"; }

using Triangles = List<uint32_t>;
template <class T> using Given = std::shared_ptr<const T>;

/** What is drawn: a mesh of the animal's, or its skin made coarser. */
struct Drawn {
  const Animal::Piece* piece = nullptr;
  Given<Floats> pos, nor, uv;
  Given<List<uint16_t>> si;
  Given<Floats> sw, col;
  Triangles idx;
  Opt<Animal::Piece::Drawn> sink;

  const Material& mat() const { return *piece->mesh->material; }
  const Str& name() const { return piece->mesh->name; }
  int points() const { return int(pos->size() / 3); }
  int triangles() const { return int(idx.size() / 3); }
};
int sum(const List<Drawn*>& of) { int n = 0; for (const Drawn* d : of) n += d->triangles(); return n; }

/** The middle of a row of a grid in what `of` says of its vertices: a ring has the vertex of its seam twice. */
V3 mid(const Floats& pos, const Floats& of, int v, int C) {
  const int w = v + C - 1, n = C > 3 && hyp(double(pos[v * 3]) - pos[w * 3], double(pos[v * 3 + 1]) - pos[w * 3 + 1], double(pos[v * 3 + 2]) - pos[w * 3 + 2]) < 1e-6 ? C - 1 : C;
  V3 out{0, 0, 0};
  for (int c = 0; c < n; c++) for (int e = 0; e < 3; e++) out[e] += double(of[(v + c) * 3 + e]) / n;
  return out;
}
/**
 * What went altogether leaves its end and its colour to what it grew out of: a quill is a dark piece and a pale one, and
 * is as long and as pale at its tip without the second.
 */
void heir(Drawn& d) {
  const List<int>& grids = d.sink->grids;
  const Floats& was = *d.pos;
  const int n = int(grids.size() / 3);
  List<uint8_t> left(d.points());
  struct Gone { V3 at, end, tint; };
  List<Gone> gone;
  List<int> stay;
  for (const uint32_t v : d.idx) left[v] = 1;
  const auto middle = [&](const Floats& of, int g, bool last) { return mid(was, of, grids[g * 3] + (last ? (grids[g * 3 + 1] - 1) * grids[g * 3 + 2] : 0), grids[g * 3 + 2]); };
  for (int g = 0; g < n; g++) {
    const auto from = left.begin() + grids[g * 3], to = from + grids[g * 3 + 1] * grids[g * 3 + 2];
    if (std::find(from, to, 1) != to) stay.push_back(g);
    else gone.push_back({middle(was, g, false), middle(was, g, true), d.col ? middle(*d.col, g, true) : V3{0, 0, 0}});
  }
  if (gone.empty()) return;
  auto pos = std::make_shared<Floats>(was);
  auto col = d.col ? std::make_shared<Floats>(*d.col) : nullptr;
  for (const int g : stay) {
    V3 to = middle(was, g, true);
    const V3* tint = nullptr;
    // (a banded one is a chain of them)
    for (int i = 0; i < 8; i++) {
      const auto next = std::find_if(gone.begin(), gone.end(), [&](const Gone& o) { return hyp(o.at[0] - to[0], o.at[1] - to[1], o.at[2] - to[2]) < NEAR; });
      if (next == gone.end()) break;
      to = next->end, tint = &next->tint;
    }
    if (!tint) continue;
    const int C = grids[g * 3 + 2], v = grids[g * 3] + (grids[g * 3 + 1] - 1) * C;
    for (int c = 0; c < C; c++) for (int e = 0; e < 3; e++) {
      (*pos)[(v + c) * 3 + e] = float(to[e]);
      if (col) (*col)[(v + c) * 3 + e] = float((*tint)[e]);
    }
  }
  // (a ring drawn together to a point has a triangle less for each side)
  const Floats& p = *pos;
  const auto same = [&](uint32_t a, uint32_t b) { return p[a * 3] == p[b * 3] && p[a * 3 + 1] == p[b * 3 + 1] && p[a * 3 + 2] == p[b * 3 + 2]; };
  Triangles idx;
  for (size_t k = 0; k < d.idx.size(); k += 3) { const uint32_t a = d.idx[k], b = d.idx[k + 1], c = d.idx[k + 2]; if (!same(a, b) && !same(b, c) && !same(a, c)) idx.insert(idx.end(), {a, b, c}); }
  d.idx = std::move(idx);
  d.pos = pos;
  if (col) d.col = col;
}
/**
 * Of locks that are as simple as they get and still too many, so many triangles' worth, and the wider for it: half of that goes to
 * the longest (an ear, a feather of the tail), and the rest evenly over all the others.
 */
void sparse(Drawn& d, double to) {
  const List<int>& grids = d.sink->grids;
  const int n = int(grids.size() / 3);
  List<int> owner(d.points(), -1), tris(n);
  List<uint8_t> stay(n);
  Floats long_(n);
  auto own = std::make_shared<Floats>(*d.pos);
  Floats& pos = *own;
  for (int g = 0; g < n; g++) std::fill_n(owner.begin() + grids[g * 3], grids[g * 3 + 1] * grids[g * 3 + 2], g);
  double all = double(d.idx.size()) / 3, due = 0.5;
  for (size_t k = 0; k < d.idx.size(); k += 3) if (owner[d.idx[k]] >= 0) tris[owner[d.idx[k]]]++;
  List<int> order;
  for (int g = 0; g < n; g++) if (tris[g]) {
    const int R = grids[g * 3 + 1], C = grids[g * 3 + 2];
    const V3 a = mid(pos, pos, grids[g * 3], C), b = mid(pos, pos, grids[g * 3] + (R - 1) * C, C);
    long_[g] = float(hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
    order.push_back(g);
  }
  double first = to / 2, rest = to;
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return long_[a] != long_[b] ? long_[a] > long_[b] : a < b; });
  for (const int g : order) {
    if (first < tris[g]) break;
    stay[g] = 1, first -= tris[g], rest -= tris[g], all -= tris[g];
  }
  const double r = rest / all, wider = min(WIDER, 1 / sqrt(r));
  for (int g = 0; g < n; g++) {
    if (!tris[g] || stay[g] || (due += r) < 1) continue;
    due -= 1, stay[g] = 1;
    const int C = grids[g * 3 + 2];
    for (int v = grids[g * 3], end = v + grids[g * 3 + 1] * C; v < end; v += C) {
      const V3 m = mid(pos, pos, v, C);
      for (int c = 0; c < C; c++) for (int e = 0; e < 3; e++) { float& x = pos[(v + c) * 3 + e]; x = float(m[e] + (x - m[e]) * wider); }
    }
  }
  Triangles idx;
  for (size_t k = 0; k < d.idx.size(); k += 3) if (owner[d.idx[k]] < 0 || stay[owner[d.idx[k]]]) idx.insert(idx.end(), {d.idx[k], d.idx[k + 1], d.idx[k + 2]});
  d.pos = own, d.idx = std::move(idx);
}

double dot(const V3& a, const V3& b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
V3 less(const V3& a, const V3& b) { return {a[0] - b[0], a[1] - b[1], a[2] - b[2]}; }
V3 cross(const V3& a, const V3& b) { return {a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]}; }
V3 on(const V3& a, const V3& u, double s, const V3& v, double t) { return {a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, a[2] + u[2] * s + v[2] * t}; }
V3 corner(const Floats& pos, uint32_t v) { return {pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]}; }
/** The place of a triangle nearest to `p`: over its face, else on the nearest of its edges. */
V3 closest(const V3& a, const V3& b, const V3& c, const V3& p) {
  const V3 u = less(b, a), v = less(c, a), w = less(p, a);
  const double uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), det = uu * vv - uv * uv;
  if (det > 1e-30) {
    const double s = (vv * wu - uv * wv) / det, t = (uu * wv - uv * wu) / det;
    if (s >= 0 && t >= 0 && s + t <= 1) return on(a, u, s, v, t);
  }
  const auto along = [&](const V3& from, const V3& way) { return on(from, way, clamp(dot(less(p, from), way) / either(dot(way, way), 1), 0, 1), way, 0); };
  V3 best = a;
  double least = INF;
  for (const V3& q : {along(a, u), along(a, v), along(b, less(c, b))}) { const V3 d = less(p, q); const double far = dot(d, d); if (far < least) least = far, best = q; }
  return best;
}
/** The place of a mesh nearest to `p`. */
V3 nearest(const Floats& pos, const Triangles& idx, const V3& p) {
  V3 best = p;
  double least = INF;
  for (size_t k = 0; k < idx.size(); k += 3) {
    const V3 q = closest(corner(pos, idx[k]), corner(pos, idx[k + 1]), corner(pos, idx[k + 2]), p), d = less(p, q);
    const double far = dot(d, d);
    if (far < least) least = far, best = q;
  }
  return best;
}
/** How far from `from` along `way` a mesh is first met, from either side, if that is less than `far`. */
Opt<double> meets(const Floats& pos, const Triangles& idx, const V3& from, const V3& way, double far) {
  double least = far;
  for (size_t k = 0; k < idx.size(); k += 3) {
    const V3 a = corner(pos, idx[k]), u = less(corner(pos, idx[k + 1]), a), v = less(corner(pos, idx[k + 2]), a), n = cross(way, v);
    const double det = dot(u, n);
    if (abs(det) < 1e-30) continue;
    const V3 w = less(from, a), m = cross(w, u);
    const double s = dot(w, n) / det, t = dot(way, m) / det, d = dot(v, m) / det;
    if (s >= 0 && t >= 0 && s + t <= 1 && d >= 0 && d < least) least = d;
  }
  return least < far ? Opt<double>(least) : std::nullopt;
}
/**
 * What stands in the skin (a claw, a tooth) is drawn back into it where its root would be out of it: a toe is
 * shorter in a skin of few triangles, and the claw would lie before it.
 */
void seated(Drawn& d, const Drawn& skin) {
  const List<int>& grids = d.sink->grids;
  const Floats& was = *d.pos;
  auto pos = std::make_shared<Floats>(was);
  for (size_t g = 0; g < grids.size(); g += 3) {
    const int v = grids[g], C = grids[g + 2], end = v + grids[g + 1] * C;
    const V3 first = mid(was, was, v, C), last = mid(was, was, end - C, C), near1 = nearest(*skin.pos, skin.idx, first), near2 = nearest(*skin.pos, skin.idx, last);
    const double far1 = sqrt(dot(less(near1, first), less(near1, first))), far2 = sqrt(dot(less(near2, last), less(near2, last)));
    const bool so = far1 <= far2;
    const V3 &root = so ? first : last, &at = so ? near1 : near2, &tip = so ? last : first;
    const double off = so ? far1 : far2, over = so ? far2 : far1;
    if (off > 0.85 * over) continue;  // (it lies along the skin)
    const V3 way = less(root, tip);
    const double long_ = either(sqrt(dot(way, way)), 1e-30);
    const V3 to{way[0] / long_, way[1] / long_, way[2] / long_};
    const Opt<double> out = meets(*skin.pos, skin.idx, tip, to, 4 * long_);
    // (past a toe that is narrower as well: to the skin next to its root)
    const V3 by = !out ? less(at, root) : on({0, 0, 0}, to, *out > long_ ? *out - OUT * long_ : 0, to, 0);
    for (int i = v; i < end; i++) for (int e = 0; e < 3; e++) { float& x = (*pos)[i * 3 + e]; x = float(x + by[e]); }
  }
  d.pos = pos;
}
/** Which points of a mesh are of one of its grids. */
List<uint8_t> gridded(const Drawn& d) {
  List<uint8_t> own(d.points());
  const List<int>& grids = d.sink->grids;
  for (size_t g = 0; g < grids.size(); g += 3) std::fill_n(own.begin() + grids[g], grids[g + 1] * grids[g + 2], uint8_t(1));
  return own;
}
/** The surfaces of a mesh that are no grids and have more than a few triangles, taken out of it. */
Opt<Drawn> sheets(Drawn& d) {
  const List<uint8_t> own = gridded(d);
  if (std::all_of(d.idx.begin(), d.idx.end(), [&](uint32_t v) { return own[v]; })) return {};
  const List<int> one = joined(*d.pos, d.idx);
  List<int> top(d.points()), many(d.points());
  for (size_t i = 0; i < top.size(); i++) top[i] = int(i);
  const auto find = [&](int i) { while (top[i] != i) i = top[i] = top[top[i]]; return i; };
  Triangles of, rest;
  for (size_t k = 0; k < d.idx.size(); k += 3) if (!own[d.idx[k]]) for (const int e : {1, 2}) { const int a = find(one[d.idx[k]]), b = find(one[d.idx[k + e]]); if (a != b) top[max(a, b)] = min(a, b); }
  for (size_t k = 0; k < d.idx.size(); k += 3) if (!own[d.idx[k]]) many[find(one[d.idx[k]])]++;
  for (size_t k = 0; k < d.idx.size(); k += 3) { Triangles& to = !own[d.idx[k]] && many[find(one[d.idx[k]])] >= SHEET ? of : rest; to.insert(to.end(), {d.idx[k], d.idx[k + 1], d.idx[k + 2]}); }
  if (of.empty()) return {};
  Drawn sheet = d;
  sheet.idx = std::move(of), sheet.sink = {};
  d.idx = std::move(rest);
  return sheet;
}
/** Those grids of a mesh that have as many points as `LARGE`, or those that have fewer, by themselves; what is in none counts as large. */
Drawn only(const Drawn& d, bool large) {
  const auto& [grids, frame, pockets] = *d.sink;
  List<uint8_t> stay(d.points());
  if (large) { stay = gridded(d); for (uint8_t& s : stay) s = !s; }
  List<int> place(grids.size() / 3, -1);
  Drawn out = d;
  out.idx.clear();
  out.sink.emplace();
  for (size_t g = 0; g < grids.size(); g += 3) if ((grids[g + 1] * grids[g + 2] >= LARGE) == large) {
    place[g / 3] = int(out.sink->grids.size() / 3);
    out.sink->grids.insert(out.sink->grids.end(), {grids[g], grids[g + 1], grids[g + 2]});
    std::fill_n(stay.begin() + grids[g], grids[g + 1] * grids[g + 2], uint8_t(1));
  }
  for (size_t k = 0; k < d.idx.size(); k += 3) if (stay[d.idx[k]]) out.idx.insert(out.idx.end(), {d.idx[k], d.idx[k + 1], d.idx[k + 2]});
  const auto moved = [&](const List<int>& list, size_t n) { List<int> to; for (size_t k = 0; k < list.size(); k += n) if (place[list[k]] >= 0) { to.push_back(place[list[k]]); for (size_t e = 1; e < n; e++) to.push_back(list[k + e]); } return to; };
  out.sink->frame = moved(frame, 3), out.sink->pockets = moved(pockets, 4);
  return out;
}
ThinMesh thinMesh(const Drawn& d) {
  ThinMesh m;
  m.pos = d.pos.get(), m.si = d.si.get(), m.sw = d.sw.get(), m.idx = &d.idx, m.grids = &d.sink->grids, m.frame = d.sink->frame, m.pockets = d.sink->pockets;
  return m;
}

/** What the vertices of a mesh of the build are put into. */
struct Welded { GameArrays a; Floats uv; List<uint8_t> ink; };

AnimalLevel weld(const Animal& animal, int lod, double most, double tall, int side) {
  const Set& own = LEVELS[lod];
  const Set set = side && side < own.atlas ? Set{own.triangles, side, min(own.coat, side >> 1)} : own;
  const List<Animal::Piece>& pieces = animal.pieces();
  const double size = max(tall, 0.05) / 1.75;
  // (what is taken out of a mesh goes to the end: what points to one of them stays right)
  std::deque<Drawn> all;
  for (const Animal::Piece& p : pieces) {
    if (most && fine(p.mesh->name)) continue;
    const std::shared_ptr<const Geometry> g = p.mesh->geometry;
    const auto of = [&](const auto& x) { return std::shared_ptr<const std::decay_t<decltype(x)>>(g, &x); };
    all.push_back({&p, of(g->position), of(g->normal), of(g->uv), of(g->skinIndex), of(g->skinWeight), p.mesh->material->vertexColors ? of(g->color) : nullptr, {g->index.begin(), g->index.end()}, p.drawn});
  }
  const std::vector<uint8_t>* coat = pieces[0].mesh->material->map ? &pieces[0].mesh->material->map->data : nullptr;
  int coatSize = pieces[0].mesh->material->map ? pieces[0].mesh->material->map->width : 0;
  Animal::Coarser less_;
  // 1. thin
  if (most) {
    // (each kind has a share of its own: of one budget the locks, which are many, would leave no hoof; what one has no use for goes to the next)
    // (and what is large among the locks, an ear, a lid or a bill, is no lock)
    List<Drawn*> locks, solid, wide;
    for (size_t i = 0, n = all.size(); i < n; i++) {
      Drawn& d = all[i];
      if (!d.sink) continue;
      if (Opt<Drawn> sheet = sheets(d)) all.push_back(std::move(*sheet)), wide.push_back(&all.back());
      if (d.piece->tags.empty()) {
        double least = 0;
        if (double(d.sink->grids.size() / 3) * 6 > STRANDS * SOLID * most) { const ThinMesh m = thinMesh(d); least = thin({&m}, 0, 0.1 * size, INF, 0, 0, true).triangles; }
        (least > STRANDS * SOLID * most ? locks : solid).push_back(&d);
        continue;
      }
      Drawn large = only(d, true);
      if (!large.idx.empty()) all.push_back(std::move(large)), solid.push_back(&all.back());
      d = only(d, false);
      locks.push_back(&d);
    }
    const double few = min(sum(locks), round(LOCKS * most)), firm = min(sum(solid), round(SOLID * most)), broad = sum(wide);
    for (Drawn* d : wide) {
      const Floats plain(d->col ? 0 : d->pos->size());
      Surface s{*d->pos, *d->nor, *d->si, *d->sw, d->idx};
      s.col = d->col ? d->col.get() : &plain, s.shade = PANES * size, s.flat = FLAT * size;
      d->idx = thinSurface(s, min(double(d->idx.size()) / 3, round((SHEETS * most * double(d->idx.size())) / 3 / broad)));
    }
    less_ = animal.coarser(most - few - firm - sum(wide), set.coat);
    const auto of = [&](const auto& x) { return std::make_shared<const std::decay_t<decltype(x)>>(x); };
    const Atlas& a = less_.atlas;
    all[0] = {&pieces[0], of(a.pos), of(a.nor), of(a.uv), of(a.si), of(a.sw), of(less_.color), a.idx, {}};
    coat = &less_.coat, coatSize = set.coat;
    double left = most - double(a.idx.size()) / 3 - sum(wide);
    for (Drawn* d : solid) if (stands(d->name())) seated(*d, all[0]);
    const auto thinned = [&](const List<Drawn*>& on, double to, bool many) {
      List<ThinMesh> of;
      List<const ThinMesh*> list;
      for (const Drawn* d : on) of.push_back(thinMesh(*d)), of.back().col = d->col.get();
      for (const ThinMesh& m : of) list.push_back(&m);
      ThinResult r = thin(list, to, 0.1 * size, INF, PAINT * size, 0, true);
      for (size_t i = 0; i < on.size(); i++) on[i]->idx = std::move(r.idx[i]), heir(*on[i]);
      const double now = sum(on);
      if (many && now > to) for (Drawn* d : on) sparse(*d, (to * double(d->idx.size())) / 3 / now);
      left -= sum(on);
    };
    if (!locks.empty()) thinned(locks, few, true);
    if (!solid.empty()) thinned(solid, left, false);
  }

  // 2. the picture
  AtlasInput input;
  enum class Kind { none, tile, square, plain };
  struct Where { Kind kind = Kind::none; Str key; };
  List<Where> where;
  for (const Drawn& d : all) {
    const Material& mat = d.mat();
    const AtlasInput::Look look{mat.roughness, mat.metalness};
    if (mat.transparent) { where.push_back({}); continue; }
    if (d.piece == &pieces[0]) {
      AtlasInput::Square q;
      q.rough = look.rough, q.metal = look.metal, q.key = "coat", q.data = coat, q.size = coatSize, q.side = min(set.coat, coatSize);
      input.squares.push_back(q), where.push_back({Kind::square, "coat"});
      continue;
    }
    if (mat.map && !mat.map->data.empty()) {
      Str key = mat.map->name;
      if (key.empty()) for (size_t i = 0; i < all.size(); i++) if (all[i].mat().map == mat.map) { key = "#" + std::to_string(i); break; }
      auto t = std::find_if(input.tiles.begin(), input.tiles.end(), [&](const auto& q) { return q.key == key; });
      if (t == input.tiles.end()) {
        AtlasInput::Tile n;
        n.rough = look.rough, n.metal = look.metal, n.key = key, n.data = &mat.map->data, n.size = mat.map->width, n.extU = n.extV = 0.02;
        t = input.tiles.insert(t, n);
      }
      const Floats& uv = *d.uv;
      for (size_t k = 0; k < d.idx.size(); k += 3) {
        const auto run = [&](int c) { const double a = uv[d.idx[k] * 2 + c], b = uv[d.idx[k + 1] * 2 + c], e = uv[d.idx[k + 2] * 2 + c]; return max(a, b, e) - min(a, b, e); };
        const double u = run(0), v = run(1);
        if (u <= CAP && v <= CAP) t->extU = max(t->extU, u + 0.02), t->extV = max(t->extV, v + 0.02);
      }
      where.push_back({Kind::tile, key});
      continue;
    }
    const auto q = std::find_if(input.plains.begin(), input.plains.end(), [&](const auto& q) { return q.rough == look.rough && q.metal == look.metal; });
    // (blocks of one size lie in the order of their names)
    const Str key = text(look.rough) + "|" + text(look.metal);
    if (q == input.plains.end()) {
      AtlasInput::Plain n;
      n.rough = look.rough, n.metal = look.metal, n.key = key;
      input.plains.push_back(n);
    }
    where.push_back({Kind::plain, key});
  }
  const int A = set.atlas;
  // (there is always a white and dull spot, for a wound: eyes alone would be too bright a one)
  const auto dull = [&] {
    const AtlasInput::Plain* best = nullptr;
    for (const AtlasInput::Plain& p : input.plains) if (p.metal == 0 && p.rough >= DULL && (!best || p.rough > best->rough)) best = &p;
    return best ? best->key : Str();
  };
  if (dull().empty()) {
    AtlasInput::Plain n;
    n.rough = 0.9, n.metal = 0, n.key = "0.9|0";
    input.plains.push_back(n);
  }
  SharpAtlas atlas = sharpAtlas(input, A);
  const Rect spot = *atlas.plain.find(dull());

  // 3. weld
  Welded solid, glass;
  List<Str> surfaces;
  const auto surface = [&](const Drawn& d) {
    // (what has no line of its own is one with what it lies on, the eye or the coat; and locks lie on each other everywhere: the hollows between them are not drawn)
    const Str name = !d.piece->ink.empty() ? d.piece->ink : ofEye(d.name()) ? "eyeWhite" : "coat";
    size_t i = std::find(surfaces.begin(), surfaces.end(), name) - surfaces.begin();
    if (i == surfaces.size()) surfaces.push_back(name);
    return uint8_t(i % 126 + (d.piece->tags.empty() ? 0 : 128));
  };
  for (size_t i = 0; i < all.size(); i++) {
    const Drawn& d = all[i];
    if (d.idx.empty()) continue;
    const Material& mat = d.mat();
    Welded& o = mat.transparent ? glass : solid;
    const uint8_t ink = mat.transparent ? 0 : surface(d);
    const Where& w = where[i];
    const double tint[] = {mat.color.r, mat.color.g, mat.color.b};
    const Rect* q = w.kind == Kind::none ? nullptr : (w.kind == Kind::tile ? atlas.tile : w.kind == Kind::square ? atlas.square : atlas.plain).find(w.key);
    const bool tiled = w.kind == Kind::tile;
    const Floats &pos = *d.pos, &nor = *d.nor, &uv = *d.uv, &sw = *d.sw;
    const List<uint16_t>& si = *d.si;
    std::unordered_map<int64_t, uint32_t> at;
    for (size_t k = 0; k < d.idx.size(); k += 3) {
      const auto low = [&](int c) { return tiled ? floor(min(double(uv[d.idx[k] * 2 + c]), double(uv[d.idx[k + 1] * 2 + c]), double(uv[d.idx[k + 2] * 2 + c])) + 1e-6) : 0.0; };
      const double du = low(0), dv = low(1);
      const auto wrap = [](double n) { return int64_t(mod(mod(n, 64) + 64, 64)); };
      for (int c = 0; c < 3; c++) {
        const uint32_t v = d.idx[k + c];
        const auto [put, fresh] = at.emplace((int64_t(v) * 64 + wrap(du)) * 64 + wrap(dv), uint32_t(o.a.position.size() / 3));
        if (fresh) {
          const auto shade = [&](double x) { return uint16_t(max(0.0, min(65535.0, round(x * 65535)))); };
          for (int e = 0; e < 3; e++) o.a.position.push_back(pos[v * 3 + e]), o.a.normal.push_back(nor[v * 3 + e]), o.a.color.push_back(shade((d.col ? double((*d.col)[v * 3 + e]) : 1) * tint[e]));
          if (mat.transparent) o.a.color.push_back(shade(mat.opacity));
          else {
            o.ink.push_back(ink);
            const auto place = [&](double x, double y) { o.uv.push_back(float(x / A)), o.uv.push_back(float(y / A)); };
            const double u = uv[v * 2], h = uv[v * 2 + 1];
            if (tiled) place(q->x + min(q->w - 0.5, (u - du) * atlas.r), q->y + min(q->h - 0.5, (h - dv) * atlas.r));
            else if (w.kind == Kind::square) place(q->x + u * q->w, q->y + h * q->w);
            else place(q->x + double(q->w) / 2, q->y + double(q->h) / 2);
          }
          // (weights go out as bytes that add up to 255 exactly)
          const double sum = either(double(sw[v * 4]) + sw[v * 4 + 1] + sw[v * 4 + 2] + sw[v * 4 + 3], 1);
          int b[4], best = 0;
          for (int e = 0; e < 4; e++) { b[e] = int(floor((sw[v * 4 + e] / sum) * 255)); if (b[e] > b[best]) best = e; }
          b[best] += 255 - b[0] - b[1] - b[2] - b[3];
          for (int e = 0; e < 4; e++) o.a.skinIndex.push_back(b[e] ? uint8_t(si[v * 4 + e]) : 0), o.a.skinWeight.push_back(uint8_t(b[e]));
        }
        o.a.index.push_back(put->second);
      }
    }
  }
  AnimalLevel l;
  l.lod = lod, l.triangles = solid.a.triangles() + glass.a.triangles();
  l.opaque = std::move(solid.a), l.opaque.uv = std::move(solid.uv), l.opaque.inkId = std::move(solid.ink);
  if (!glass.a.index.empty()) l.glass = std::move(glass.a);
  l.white = {(spot.x + double(spot.w) / 2) / A, (spot.y + double(spot.h) / 2) / A};
  if (const auto i = std::find(surfaces.begin(), surfaces.end(), "coat"); i != surfaces.end()) l.coat = int(i - surfaces.begin());
  l.atlas = std::move(atlas.px), l.side = A;
  if (!lod) l.made = std::move(atlas.made), l.glow = std::move(atlas.glow), l.small = atlas.side;
  return l;
}
}  // namespace

AnimalLevels animalLevels(const AnimalConfig& config, const List<int>& lods, int side) {
  AnimalLevels out;
  const double own = config.detail;
  std::vector<std::pair<double, std::unique_ptr<Animal>>> made;
  const auto at = [&](double detail) -> std::unique_ptr<Animal>& {
    for (auto& [d, a] : made) if (d == detail) return a;
    AnimalConfig c = config;
    c.detail = detail;
    return made.emplace_back(detail, std::make_unique<Animal>(c)).second;
  };
  for (const int lod : lods) {
    if (lod < 0 || lod > 3) throw Refused("an animal has the levels 0 to 3, not " + std::to_string(lod));
    const Animal& a = *at(lod ? DRAWN * own : own);
    const Floats& pos = a.pieces()[0].mesh->geometry->position;
    double lo = INF, hi = -INF;
    for (size_t i = 1; i < pos.size(); i += 3) lo = min(lo, double(pos[i])), hi = max(hi, double(pos[i]));
    const double tall = hi - lo;
    out.levels.push_back(weld(a, lod, LEVELS[lod].triangles * (tall < SMALL ? FEWER : 1), tall, side));
  }
  out.animal = std::move(at(DRAWN * own));
  return out;
}

}  // namespace fx::animals
