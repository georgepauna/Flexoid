#include "game.h"

#include "../core/flat.h"
#include "../core/math.h"
#include "../game/arms.h"
#include "light.h"
#include "paint.h"

namespace fx::facet {
using namespace game;
namespace {

/** How many times bigger the triangles of each level are made than those of the one before. */
const Doubles STEPS[] = {{}, {1.3}, {1.3, 1.6}, {1.3, 1.6, 1.7}};

struct Out {
  Floats pos, nor, uv;
  Doubles col;
  List<uint8_t> si, sw;
  List<uint32_t> idx;
  List<Floats> moved, turned, tinted;
  List<uint8_t> owned;
  Opt<Named<GameChannel>> channels;
  Opt<List<int>> bare;
  explicit Out(size_t shapes) : moved(shapes), turned(shapes), tinted(shapes) {}
  int count() const { return int(pos.size() / 3); }
};

}  // namespace

FacetBuilds::FacetBuilds(List<GamePiece> given, double K, const FacetFace* who, Doubles joints) : pieces(std::move(given)), K(K), who(who ? Opt<FacetFace>(*who) : std::nullopt), joints(std::move(joints)) {
  Named<List<const GamePiece*>> things;
  for (const GamePiece& p : pieces) if (p.thing.empty() || p.home) own.push_back(&p); else things[p.thing].push_back(&p);
  if (!own.empty()) figure = std::make_unique<Cuttings>(own, K, who);
  for (const auto& [id, of] : things) alone[id] = std::make_unique<Cuttings>(of, K, nullptr, true);
}
FacetBuilds::~FacetBuilds() = default;
void FacetBuilds::paint(const FacetFace* face) {
  arms = nullptr;
  who = face ? Opt<FacetFace>(*face) : std::nullopt;
  if (face && figure) figure->paint(*face);
}

GameData FacetBuilds::at(const GameSettings& opts) {
  if (opts.only == "arms" && !joints.empty()) {
    GameSettings all = opts;
    all.only = "all", all.face = false;
    if (!arms) arms = std::make_unique<FacetBuilds>(armPieces(pieces, joints), K, who ? &*who : nullptr, joints);
    GameData d = arms->at(all);
    d.opaque = parted(d.opaque);
    if (d.glass) d.glass = parted(*d.glass);
    return closeArms(std::move(d), joints);
  }
  // so many triangles at the most: they are made bigger until they are so few
  // (a thing keeps its shape longer: nobody looks at a cup from as far as at a crowd)
  const auto within = [&](Cuttings& of, double most, bool thing) {
    Doubles steps = STEPS[opts.lod];
    const auto cut = [&] { return thing ? of.cut(Doubles(steps.begin(), steps.end() - (steps.empty() ? 0 : 1))) : of.cut(steps, opts.smallest); };
    double n = cut();
    for (int k = 0; k < 5 && most > 0 && n > most; k++) steps.push_back(max(1.1, 1.05 * sqrt(n / most))), n = cut();
    return of.done();
  };
  const List<Facets> cut = figure ? within(*figure, opts.triangles, false) : List<Facets>();

  // shapes laid over the pieces go with their corners: a face's where they are asked for, and what bends a thing always
  const List<Morph> none;
  const auto moves = [&](const Facets& f) -> const List<Morph>& { return opts.face || !f.piece->thing.empty() ? f.geometry->morphs : none; };
  const auto named = [](const List<Morph>& of, const Str& name) -> const Morph* {
    const auto m = std::find_if(of.begin(), of.end(), [&](const Morph& m) { return m.name == name; });
    return m == of.end() ? nullptr : &*m;
  };
  const auto namesOf = [&](const List<Facets>& of) {
    List<Str> names;
    for (const Facets& f : of) for (const Morph& m : moves(f)) if (!includes(names, m.name)) names.push_back(m.name);
    return names;
  };
  const List<Str> names = namesOf(cut);
  const bool close = opts.lod <= 1 && opts.face, fewer = opts.bones == "few";
  Opt<std::array<Mitten, 2>> mitts;
  if (fewer && !joints.empty()) mitts = mittens(joints, K);
  const auto lay = [&](Out& o, const Facets& f, const List<Str>& shapes, bool rigid, bool glass, bool looks) {
    const GamePiece& p = *f.piece;
    const List<int>& tri = f.tri;
    const Floats& pos = f.pos;
    const Geometry& from = *f.geometry;
    const Color& tint = p.material->color;
    const int S = int(shapes.size());
    List<const Floats*> moved(S), hues(S);
    for (int k = 0; k < S; k++) if (const Morph* m = named(moves(f), shapes[k])) {
      moved[k] = &m->position;
      if (looks && !m->color.empty()) hues[k] = &m->color;
    }
    Flat<uint32_t> at(tri.size() / 4);
    const int first = o.count();
    const auto put = [&](int v) {
      const uint32_t n = o.count();
      for (int q = 0; q < 3; q++) o.pos.push_back(pos[v * 3 + q]), o.nor.push_back(0), o.col.push_back(0);
      if (glass) o.col.push_back(p.material->opacity);
      o.uv.push_back(0), o.uv.push_back(0);
      for (int k = 0; k < S; k++) for (int q = 0; q < 3; q++) o.moved[k].push_back(moved[k] ? (*moved[k])[v * 3 + q] : 0), o.turned[k].push_back(0), o.tinted[k].push_back(0);
      if (!rigid) hang(o.si, o.sw, from.position, from.skinIndex, from.skinWeight, v, fewer, mitts);
      o.owned.push_back(0);
      return n;
    };
    for (size_t t = 0; t < tri.size(); t += 3) {
      const std::array<int, 3> v{tri[t], tri[t + 1], tri[t + 2]};
      std::array<uint32_t, 3> n{};
      for (int c = 0; c < 3; c++) {
        const auto [had, fresh] = at.put(v[c], 0);
        if (fresh) had = put(v[c]);
        n[c] = had;
      }
      // the corner that says it: one that says nothing yet, or another in the same place
      int k = !o.owned[n[0]] ? 0 : !o.owned[n[1]] ? 1 : !o.owned[n[2]] ? 2 : -1;
      if (k < 0) k = 0, n[0] = put(v[0]);
      const size_t a = n[k];
      o.owned[a] = 1;
      o.idx.insert(o.idx.end(), {n[k], n[(k + 1) % 3], n[(k + 2) % 3]});
      const auto faces = [&](const Floats* shape) -> V3 {
        const auto c = [&](int i, int q) { return double(pos[v[i] * 3 + q]) + (shape ? double((*shape)[v[i] * 3 + q]) : 0); };
        const double ux = c(1, 0) - c(0, 0), uy = c(1, 1) - c(0, 1), uz = c(1, 2) - c(0, 2), wx = c(2, 0) - c(0, 0), wy = c(2, 1) - c(0, 1), wz = c(2, 2) - c(0, 2);
        const double x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = either(hyp(x, y, z), 1);
        return {x / l, y / l, z / l};
      };
      const V3 flat = S ? faces(nullptr) : V3{}, way{f.faces[t], f.faces[t + 1], f.faces[t + 2]}, color = greyed(f.tone[t] * tint.r, f.tone[t + 1] * tint.g, f.tone[t + 2] * tint.b);
      const int size = glass ? 4 : 3;
      for (int q = 0; q < 3; q++) o.nor[a * 3 + q] = float(way[q]), o.col[a * size + q] = color[q];
      const double own = told(pos, v[k], v[(k + 1) % 3], v[(k + 2) % 3], way[0], way[1], way[2], !f.planes.empty() && f.planes[t / 3] ? 0 : f.paint);
      o.uv[a * 2] = f.glow ? (*f.glow)[t / 3] : float(shaped(pos, v[k], v[(k + 1) % 3], v[(k + 2) % 3], way[0], way[1], way[2], own)), o.uv[a * 2 + 1] = float(own);
      if (looks) for (int i = 0; i < S; i++) {
        const Floats *m = moved[i], *h = hues[i];
        if (m && std::any_of(v.begin(), v.end(), [&](int x) { return (*m)[x * 3] != 0 || (*m)[x * 3 + 1] != 0 || (*m)[x * 3 + 2] != 0; })) {
          const V3 to = faces(m);
          for (int q = 0; q < 3; q++) o.turned[i][a * 3 + q] = float(to[q] - flat[q]);
        }
        if (!h) continue;
        V3 mean;
        for (int q = 0; q < 3; q++) mean[q] = ((double((*h)[v[0] * 3 + q]) + (*h)[v[1] * 3 + q] + (*h)[v[2] * 3 + q]) / 3) * f.tone[t + q];
        const V3 as = greyed(mean[0] * tint.r, mean[1] * tint.g, mean[2] * tint.b);
        for (int q = 0; q < 3; q++) o.tinted[i][a * 3 + q] = float(as[q] - LEAST);
      }
    }
    if (!glass && (p.key == "body_skin" || p.key == "body_head" || p.key == "body_ear") && o.count() > first) {
      if (!o.bare) o.bare.emplace();
      o.bare->push_back(first), o.bare->push_back(o.count() - first);
    }
    if (opts.channels) {
      if (!o.channels) o.channels.emplace();
      if (!o.channels->has(p.key)) (*o.channels)[p.key] = {{}, {tint.r, tint.g, tint.b}, 1, true};
      List<int>& runs = (*o.channels)[p.key].at;
      runs.push_back(first), runs.push_back(o.count() - first);
    }
  };
  const auto arrays = [](Out& o, const List<Str>& shapes, bool alpha) {
    GameArrays a;
    const auto some = [&](List<Floats>& of, Opt<Named<Floats>>& to) {
      for (size_t k = 0; k < of.size(); k++) if (std::any_of(of[k].begin(), of[k].end(), [](float x) { return x != 0; })) { if (!to) to.emplace(); to->emplace_back(shapes[k], std::move(of[k])); }
    };
    for (const double c : o.col) a.color.push_back(static_cast<uint16_t>(max(0, min(65535, round(c * 65535)))));
    a.position = std::move(o.pos), a.normal = std::move(o.nor), a.skinIndex = std::move(o.si), a.skinWeight = std::move(o.sw), a.index = std::move(o.idx);
    if (!alpha) a.uv = std::move(o.uv);
    some(o.moved, a.shapes), some(o.turned, a.turns), some(o.tinted, a.tints);
    a.channels = std::move(o.channels), a.bare = std::move(o.bare);
    return a;
  };
  Out body(0), glass(0), face(names.size());
  for (const Facets& f : cut) {
    const bool clear = f.piece->material->transparent, moving = !clear && !moves(f).empty();
    lay(clear ? glass : moving ? face : body, f, moving ? names : List<Str>(), false, clear, moving && close);
  }
  GameData d;
  d.K = K;
  d.faceted = true;
  int count = 0;
  for (const auto& [id, of] : alone) {
    const List<Facets> parts = within(*of, opts.thing, true);
    const List<Str> shapes = namesOf(parts);
    Out o(shapes.size());
    for (const Facets& f : parts) lay(o, f, shapes, true, false, true);
    if (o.idx.empty()) continue;
    if (!d.things) d.things.emplace();
    d.things->push_back({id, arrays(o, shapes, false)});
    count += d.things->back().arrays.triangles();
  }
  d.opaque = arrays(body, {}, false);
  if (!glass.idx.empty()) d.glass = arrays(glass, {}, true);
  if (!face.idx.empty()) d.face = arrays(face, names, false);
  // (white, for a renderer that will have one)
  d.atlas.assign(4 * 4 * 4, 255);
  d.side = 4;
  int from = 0;
  for (const GamePiece* p : own) from += int(p->geometry->index.size() / 3);
  d.stats = {d.opaque.triangles() + (d.glass ? d.glass->triangles() : 0) + (d.face ? d.face->triangles() : 0), from, 0, 0, 0, {}};
  if (d.things) d.stats.things = count;
  return d;
}

GameArrays parted(const GameArrays& a) {
  const int n = int(a.index.size()), nv = a.vertices();
  const List<uint32_t>& ix = a.index;
  const auto own = [&](const auto& from, bool first = false) {
    const int per = int(from.size() / nv);
    std::decay_t<decltype(from)> out(size_t(n) * per);
    for (int i = 0; i < n; i++) for (int k = 0; k < per; k++) out[size_t(i) * per + k] = from[size_t(ix[first ? i - i % 3 : i]) * per + k];
    return out;
  };
  const auto each = [&](const Opt<Named<Floats>>& by, bool first) {
    Opt<Named<Floats>> out;
    if (by) for (out.emplace(); const auto& [name, m] : *by) out->emplace_back(name, own(m, first));
    return out;
  };
  GameArrays r{.position = own(a.position), .normal = own(a.normal, true)};
  if (a.uv) r.uv = own(*a.uv, true);
  if (a.inkId) r.inkId = own(*a.inkId, true);
  r.color = own(a.color, true), r.skinIndex = own(a.skinIndex), r.skinWeight = own(a.skinWeight);
  r.index.resize(n);
  std::iota(r.index.begin(), r.index.end(), 0u);
  r.shapes = each(a.shapes, false), r.turns = each(a.turns, true), r.tints = each(a.tints, true);
  if (a.channels) for (r.channels.emplace(); const auto& [name, ch] : *a.channels) {
    GameChannel mine = ch;
    List<int>& at = mine.at;
    at.clear();
    for (int i = 0; i < n; i++) {
      bool in = false;
      for (size_t k = 0; k < ch.at.size() && !in; k += 2) in = int(ix[i]) >= ch.at[k] && int(ix[i]) < ch.at[k] + ch.at[k + 1];
      if (!in) continue;
      if (!at.empty() && at[at.size() - 2] + at.back() == i) at.back()++;
      else at.push_back(i), at.push_back(1);
    }
    r.channels->emplace_back(name, std::move(mine));
  }
  return r;
}

}  // namespace fx::facet
