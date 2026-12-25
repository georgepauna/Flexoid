#pragma once
#include "../base.h"

namespace fx::game {

/**
 * The atlas of a sharp game build: every inked tile at the size the full build
 * shows it, the painted face at its own, and beside the picture two small
 * textures that say what each spot is made of.
 *
 * A tile repeats over a surface; in an atlas it cannot. So each tile gets a
 * block a little larger than one repeat, drawn on past its edge, and every
 * triangle is moved into the block by whole repeats: the block has to be as
 * much larger than the tile as the longest triangle is. Surfaces with no tile
 * share a plain white patch per kind of material.
 */
struct Rect { int x = 0, y = 0, w = 0, h = 0; };

struct AtlasInput {
  /** What a surface is made of: how rough it is, how much of a metal. */
  struct Look { double rough = 1, metal = 0; };
  /** `extU`, `extV`: the longest triangle on the tile, in repeats. */
  struct Tile : Look { Str key; const std::vector<uint8_t>* data = nullptr; int size = 0; double extU = 0, extV = 0; };
  /** Painted textures that are used once, whole: the face, the eye. */
  struct Square : Look { Str key; const std::vector<uint8_t>* data = nullptr; int size = 0; int side = 0; };
  struct Plain : Look { Str key; Opt<V3> glow; };
  List<Tile> tiles;
  List<Square> squares;
  List<Plain> plains;
};
struct SharpAtlas {
  List<uint8_t> px;
  /** Roughness in green and metalness in blue, as glTF reads them; `side` pixels square. */
  List<uint8_t> made;
  /** What glows, in its colour, or nothing when nothing does. */
  Opt<List<uint8_t>> glow;
  int side = 0;
  /** Pixels one repeat of a tile takes. */
  int r = 0;
  Named<Rect> tile;
  Named<Rect> square;
  Named<Rect> plain;
};

SharpAtlas sharpAtlas(const AtlasInput& input, int A);

}  // namespace fx::game
