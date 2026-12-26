#pragma once
#include "../game/bake.h"
#include "index.h"

namespace fx::facet {

/**
 * The game build of a faceted figure. A triangle is one colour all over and faces one way, and that is told once: its
 * first corner says it (what a card calls the provoking vertex), so that corners are shared all the same and there is
 * about one to a triangle, not three. There is no picture. What a level further off has is what the level before it
 * had with more of the corners gone, so that little of a figure changes where one takes over from the other.
 *
 * The whole bake, as `bakeGameData` makes one for the other looks. `who`: the face, null for things alone.
 */
game::GameData bakeFacets(const List<game::GamePiece>& pieces, double K, const FacetFace* who, const game::GameSettings& opts, const Doubles& joints = {});

/** The same mesh with every triangle on three corners of its own, each saying what the first of them said: for what cuts it, and for a file that knows of no such thing. */
game::GameArrays parted(const game::GameArrays& a);

}  // namespace fx::facet
