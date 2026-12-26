#include "lend.h"

#include <mutex>

namespace fx::game {

namespace {
std::shared_ptr<Geometry> geometryOf(const GameArrays& a, double K) {
  auto g = std::make_shared<Geometry>();
  g->position = a.position;
  g->normal = a.normal;
  if (a.uv) g->uv = *a.uv;
  if (a.inkId) g->inkId = *a.inkId;
  g->skinIndex.assign(a.skinIndex.begin(), a.skinIndex.end());
  g->skinWeight.reserve(a.skinWeight.size());
  for (const uint8_t w : a.skinWeight) g->skinWeight.push_back(float(w / 255.0));
  g->index = a.index;
  g->wide = a.wide();
  if (a.shapes)
    for (const auto& [name, moved] : *a.shapes) {
      const Floats* turns = a.turns ? a.turns->find(name) : nullptr;
      const Floats* tints = a.tints ? a.tints->find(name) : nullptr;
      g->morphs.push_back({name, moved, turns ? *turns : Floats(), tints ? *tints : Floats()});
    }
  // a figure moves inside the sphere it is given; a thing is stiff, and has its own
  if (!a.skinIndex.empty()) g->boundingSphere = Sphere{Vec3(0, 1 * K, 0), 2.5 * K};
  else g->computeBoundingSphere();
  return g;
}
}  // namespace

std::shared_ptr<const GameBuild> gameMeshes(const GameData& d) {
  auto b = std::make_shared<GameBuild>();
  const auto lit = [](const GameArrays& a) { if (a.uv) for (size_t i = 0; i < a.uv->size(); i += 2) if ((*a.uv)[i] > 0 && (*a.uv)[i + 1] == 0) return true; return false; };
  const bool glows = d.faceted && (lit(d.opaque) || (d.face && lit(*d.face)) || (d.things && std::any_of(d.things->begin(), d.things->end(), [&](const GameThing& t) { return lit(t.arrays); })));
  auto material = std::make_shared<Material>();
  material->name = "flexoid_game";
  material->vertexColors = true;
  material->roughness = 0.9;
  material->doubleSide = true;
  if (d.made || (d.relief && d.stuff)) material->roughness = material->metalness = 1;
  if (d.glow) material->emissive = Color(1, 1, 1), material->emissiveIntensity = GLOW;
  // (one picture for everything: paint and flat colour are told by how it takes the light)
  if (d.faceted) material->shading = Shading::facetTold, material->roughness = 1, material->glows = glows;
  else if (d.source) {
    const SurfaceKind how = surfaceKind(resolveStyle(d.source->config.style).surface);
    material->shading = how == SurfaceKind::painted ? Shading::painted : how == SurfaceKind::flat ? Shading::flat : Shading::plain;
  }
  b->opaque = {geometryOf(d.opaque, d.K), material};
  if (d.glass) {
    auto glass = std::make_shared<Material>();
    glass->name = "flexoid_game_glass";
    glass->vertexColors = glass->transparent = glass->forceSinglePass = glass->doubleSide = true;
    glass->depthWrite = false;
    glass->roughness = 0.12;
    glass->metalness = 0.1;
    if (d.faceted) glass->shading = Shading::facetTold, glass->roughness = 0.4, glass->metalness = 0;
    b->glass = GameMesh{geometryOf(*d.glass, d.K), glass};
  }
  if (d.face) b->face = GameMesh{geometryOf(*d.face, d.K), material};
  if (d.things) for (const GameThing& t : *d.things) b->things[t.id] = {geometryOf(t.arrays, d.K), material};
  b->stats = d.stats;
  return b;
}

std::shared_ptr<const GameBuild> meshesOf(const std::shared_ptr<const GameData>& data, bool share) {
  if (!share) return gameMeshes(*data);
  /** The meshes of builds that several characters show together, by the data they are of. */
  struct Lent { std::weak_ptr<const GameData> of; std::weak_ptr<const GameBuild> build; };
  static std::mutex one;
  static std::unordered_map<const GameData*, Lent> lent;
  const std::scoped_lock lock(one);
  std::erase_if(lent, [](const auto& l) { return l.second.of.expired(); });
  Lent& l = lent[data.get()];
  std::shared_ptr<const GameBuild> all = l.build.lock();
  if (!all) all = gameMeshes(*data), l = {data, all};
  // (a figure keeps the meshes and not the build: each of them has all of it, so that it is there for the next one for as long as anybody shows any)
  auto b = std::make_shared<GameBuild>(*all);
  const auto lend = [&](GameMesh& m) { m = {.geometry = {all, m.geometry.get()}, .material = {all, m.material.get()}}; };
  lend(b->opaque);
  if (b->glass) lend(*b->glass);
  if (b->face) lend(*b->face);
  for (auto& of : b->things) lend(of.second);
  return b;
}

}  // namespace fx::game
