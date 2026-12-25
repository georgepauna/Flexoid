#pragma once
#include "Animal.h"

namespace fx::animals {

struct AnimalExportOptions {
  /** Which clips the file has. Default: all of them; an empty list for none. */
  Opt<List<Str>> animations = {};
};
/** The animal as a binary glTF: its meshes, its skeleton with the anchors, and its clips, each with what it says of itself as extras. */
std::vector<uint8_t> exportAnimal(Animal& animal, const AnimalExportOptions& o = {});

}  // namespace fx::animals
