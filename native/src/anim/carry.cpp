#include "carry.h"
#include "../core/builder.h"
#include "../parts/types.h"

namespace fx::anim {

namespace {

/** What was found on a body, by the place and the kind of thing. */
Named<Opt<Kept>>& usualOf(const Rig& rig) { return ofBody<Named<Opt<Kept>>, struct Usual>(rig); }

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
