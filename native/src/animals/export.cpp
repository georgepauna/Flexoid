#include "export.h"

#include "../extras.h"
#include "../json.h"
#include "../three/gltf.h"
#include "../userdata.h"

namespace fx::animals {

namespace {
/** What a mesh of an animal says of itself: how it is inked, what it looks like, whether it is worn. */
Str saidOf(const Animal::Piece& p) {
  Json j;
  j.open();
  // (as a hologram it has no ink at all: `Hologram::add`)
  const bool thin = p.look && !p.look->ink, none = saidBy(p.mesh.get()).noInk == "all";
  if (!thin) j.field("ink", p.ink);
  else none ? j.field("noInk", true) : j.field("noInk", "clear");
  if (!p.tags.empty()) j.field("inkValleys", false);
  if (p.look) {
    j.key("look").open().field("kind", p.look->kind).field("color", p.look->color).field("opacity", p.look->opacity);
    if (!p.look->ink) j.field("ink", false);
    j.close();
  }
  if (p.worn) j.field("worn", true);
  if (none && !thin) j.field("noInk", true);
  return j.close().out;
}
/** And a clip, once it is made for one animal. */
Str saidOf(const AnimalClipInfo& i) {
  Json j;
  j.open().field("label", i.label).field("kind", i.kind).field("loop", i.loop).field("speed", i.speed).field("marks", i.marks);
  if (!i.into.empty()) j.field("into", i.into);
  return j.close().out;
}
}  // namespace

std::vector<uint8_t> exportAnimal(Animal& animal, const AnimalExportOptions& o) {
  List<std::shared_ptr<AnimationClip>> animations;
  for (const Str& n : o.animations ? *o.animations : animal.clipNames()) animations.push_back(animal.getClip(n));
  // (as it stands, wherever it is and whatever it does)
  struct Was { Object3D* o; Vec3 p; Quat q; Vec3 s; };
  struct Back {
    List<Was> all;
    Object3D* root;
    void keep(Object3D* o) { all.push_back({o, o->position, o->quaternion, o->scale}); }
    ~Back() {
      for (const Was& w : all) w.o->position = w.p, w.o->quaternion = w.q, w.o->scale = w.s;
      root->updateMatrixWorld(true);
    }
  } back{{}, animal.object.get()};
  back.keep(back.root);
  back.root->position.set(0, 0, 0);
  back.root->quaternion = Quat();
  const Skel& skel = animal.inside().skel;
  for (size_t i = 0; i < skel.names.size(); i++) {
    Joint* b = *animal.bones.find(skel.names[i]);
    const int up = skel.parent[i];
    back.keep(b);
    b->position = skel.at[i];
    if (up >= 0) b->position.sub(skel.at[up]);
    b->position.multiplyScalar(animal.scale());
    b->quaternion = Quat();
    b->scale.set(1, 1, 1);
  }
  if (animal.object->name.empty()) animal.object->name = animal.species().id;
  animal.object->updateMatrixWorld(true);
  std::unordered_map<const Geometry*, std::shared_ptr<const gltf::Shape>> shapes;
  const gltf::Options options{
    .drawn = [&](const Mesh& m) {
      auto& shape = shapes[m.geometry.get()];
      if (!shape) shape = std::make_shared<gltf::Shape>(gltf::shapeOf(*m.geometry));
      return gltf::Drawn{shape, m.material};
    },
    .node = [&](const Object3D& object) {
      for (const Animal::Piece& p : animal.pieces()) if (p.mesh.get() == &object) return saidOf(p);
      return extrasOf(object);
    },
    .material = [](const Material& m) { return extrasOf(m); },
    .clip = [&](const AnimationClip& c) { return saidOf(animal.info(c.name)); },
    .animations = std::move(animations),
  };
  return gltf::write({animal.object.get()}, options).glb();
}

}  // namespace fx::animals
