#pragma once
#include "../game/data.h"
#include "Animal.h"

namespace fx::animals {

/**
 * The game build of an animal: all of it as one skinned mesh with one picture, and a second one for what is seen
 * through. It is made for the renderer that draws people, and laid out as theirs is (`game/bake.h`).
 *
 * One animal, drawn half as finely as usual, is what levels 1 to 3 are made of. Its skin is no grid: edges are taken out of
 * it (`thin.h`) before its coat is laid out flat. What sits on it (hooves, eyes, teeth, horns, locks) is made of grids, and is
 * thinned row by row as a person's clothes are. The coat is painted for each level, and has a square of its picture for
 * itself; the inked tiles of the rest have a block each.
 */
struct AnimalLevel {
  int lod = 1;
  game::GameArrays opaque;
  Opt<game::GameArrays> glass;
  /** RGBA, `side` pixels square, laid out in blocks. */
  List<uint8_t> atlas;
  int side = 0;
  /** Level 0: roughness and metalness, and what glows if anything does, `small` pixels square. */
  Opt<List<uint8_t>> made;
  Opt<List<uint8_t>> glow;
  int small = 0;
  int triangles = 0;
  /** A place in the picture that is white and dull all round, and the number the coat has among the surfaces: for what is laid on it (`layPatches`). */
  V2 white{};
  int coat = 0;
};
/** The levels that are asked for, `side` the most pixels their pictures have a side (0: as many as is usual); and the animal levels 1 to 3 are made of, whichever were asked for: its bones and its clips are those of all of them. */
struct AnimalLevels { List<AnimalLevel> levels; std::unique_ptr<Animal> animal; };
AnimalLevels animalLevels(const AnimalConfig& config, const List<int>& lods = {1, 2, 3}, int side = 0);

}  // namespace fx::animals
