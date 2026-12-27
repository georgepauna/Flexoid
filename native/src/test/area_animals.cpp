// The first breed of every kind: its flesh, its coat's picture, every mesh; and that without its hide or its feathers.
#include "../animals/Animal.h"
#include "../materials.h"
#include "../three/scene.h"
#include "areas.h"

namespace fx::test {

Str beast(const Str& name, const animals::AnimalConfig& config) {
  animals::Animal a(config);
  const animals::FleshMesh& skin = a.inside().skin;
  Pieces meshes, coats;
  bool coat = false;
  a.object->traverse([&](const Object3D* o) {
    const auto* m = dynamic_cast<const SkinnedMesh*>(o);
    if (!m) return;
    geometry(meshes.add(m->name), *m->geometry);
    if (const Texture& map = m->material->map; map && map->name == "coat") coats.add(map->data), coat = true;
  });
  List<std::pair<Str, Str>> of{{"position", hash({skin.pos})}, {"normal", hash({skin.nor})}, {"index", hash({skin.idx})}, {"skinIndex", hash({skin.si})}, {"skinWeight", hash({skin.sw})}, {"meshes", meshes.hash()}};
  if (coat) of.push_back({"coat", coats.hash()});
  return line(name, of);
}

List<Job> area_animals() {
  List<Job> out;
  for (const animals::SpeciesDef* s : animals::listSpecies()) {
    const Str breed = s->breeds.front().first, name = s->id + " " + breed;
    out.push_back({{name}, [=] { return List<Str>{beast(name, {.species = s->id, .breed = breed, .style = STYLES.inked, .detail = 0.4})}; }});
    if (animals::strippedAs(*s) == animals::Bare::no) continue;
    const Str bare = name + " stripped";
    out.push_back({{bare}, [=] { return List<Str>{beast(bare, {.species = s->id, .breed = breed, .stripped = true, .style = STYLES.inked, .detail = 0.4})}; }});
  }
  return out;
}

}  // namespace fx::test
