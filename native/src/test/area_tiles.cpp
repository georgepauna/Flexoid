// The tiles of every kind of material, new to torn.
#include "../textures.h"
#include "areas.h"

namespace fx::test {

List<Job> area_tiles() {
  List<Job> out;
  for (const char* kind : {"cloth", "camo", "stripe", "check", "braid", "denim", "knit", "felt", "straw", "leather", "rubber", "metal", "mail", "skin", "hair", "fur", "glass", "plastic", "eye", "glow"})
    for (int wear = 0; wear < 4; wear++) {
      const Str name = Str(kind) + " " + std::to_string(wear);
      out.push_back({{name}, [=]() -> List<Str> {
        const TextureSet* t = getTextures(kind, wear);
        if (!t) return {};
        return {line(name, {{"map", hash({t->map->data})}})};
      }});
    }
  return out;
}

}  // namespace fx::test
