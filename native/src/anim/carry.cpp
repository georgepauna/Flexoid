#include "carry.h"
#include "../core/builder.h"
#include "../parts/types.h"

namespace fx::anim {

namespace {

/** What was found for the last few skeletons on this thread, by the place and the kind of thing. */
struct Usual {
  BodyParams params;
  double K;
  std::array<Vec3, BONE_COUNT> joints;
  Named<Opt<Kept>> made;
};
Named<Opt<Kept>>& usualOf(const Rig& rig) {
  thread_local List<std::unique_ptr<Usual>> usual;
  for (const auto& u : usual) if (u->K == rig.K && u->params == rig.params && u->joints == rig.joints) return u->made;
  if (usual.size() >= 8) usual.erase(usual.begin());
  usual.push_back(std::make_unique<Usual>(Usual{rig.params, rig.K, rig.joints, {}}));
  return usual.back()->made;
}

}  // namespace

Opt<Kept> usualCarry(const Rig& rig, const CarryId& id, const Str& holds) {
  const Str key = id + " " + holds;
  if (const auto* known = usualOf(rig).find(key)) return *known;
  Opt<Kept> found;
  List<CarryId> places = {id};
  if (const CarryId across = mirrorCarry(id); across != id) places.push_back(across);
  for (const CarryId& from : places) {
    if (found) break;
    for (const std::string_view slot : parts::SLOTS) {
      const parts::PartDef* def = nullptr;
      for (const parts::PartDef* p : parts::listParts(slot)) {
        const Str* keeps = p->keeps.find(from);
        if (keeps && *keeps == holds) { def = p; break; }
      }
      if (!def) continue;
      parts::Ctx c(rig);
      MeshBuilder b;
      c.b = &b;
      c.begin(def, 0);
      def->build(c);
      for (const Kept& k : c.kept) if (k.id == from) { found = from == id ? k : mirrorKept(k); break; }
      break;
    }
  }
  return usualOf(rig)[key] = found;
}

Opt<Given> clipCarry(const ClipCarry& use, const Rig& rig, const List<Kept>& kept) {
  for (const CarryId& id : use.points)
    for (const Kept& k : kept) if (k.id == id && includes(use.holds, k.holds)) return Given{k, true};
  for (const CarryId& id : use.points) for (const Str& holds : use.holds)
    if (const Opt<Kept> k = usualCarry(rig, id, holds)) return Given{*k, false};
  return {};
}

}  // namespace fx::anim
