// Every part by itself on the usual body, as the full build has it, and the body as the part leaves it.
#include "../Flexoid.h"
#include "../parts/types.h"
#include "../three/scene.h"
#include "areas.h"

namespace fx::test {

List<Job> area_parts() {
  List<Job> out;
  for (const std::string_view slot : parts::SLOTS)
    for (const parts::PartDef* p : parts::listParts(slot)) {
      const Str name = Str(slot) + " " + p->id;
      out.push_back({{name}, [=, id = p->id] {
        FlexoidConfig config;
        config.parts[slot] = id;
        Flexoid f(config, {.faceResolution = 64});
        Named<Pieces> of;
        f.object->traverse([&](const Object3D* o) {
          const auto* m = dynamic_cast<const SkinnedMesh*>(o);
          if (!m) return;
          Pieces& to = of[startsWith(m->name, Str(slot) + "_") ? m->name.substr(slot.size() + 1) : "rest"];
          geometry(to.add(m->name), *m->geometry);
        });
        List<std::pair<Str, Str>> hashes;
        for (const auto& [channel, pieces] : of) hashes.push_back({channel, pieces.hash()});
        return List<Str>{line(name, hashes)};
      }});
    }
  return out;
}

}  // namespace fx::test
