// A mesh of a game build as a renderer for games draws it (docs/NATIVE.md, "What there is to draw"): 32 bytes a vertex where
// the arrays have 47, in two runs. The first is all that a shadow wants: where a vertex is and which bones it hangs on. The
// second is how it looks. What is made is the build's own arrays (`game/`); here they are only written down smaller.
#pragma once
#include <span>

#include "../include/flexoid.h"
#include "game/data.h"
#include "props/base.h"

namespace fx {

/** The arrays of a mesh, packed. `kind`: what `Piece::kind` says. `names`: every shape it can have, in the order they are numbered by: those of a face, or of a prop. */
flexoid::Piece tight(const game::GameArrays& a, std::string_view kind, std::span<const std::string_view> names);
/** The arrays again, from a mesh of a level: for what is laid on it (`patch.h`). Of flat triangles the number of the surface says which are skin (1). */
game::GameArrays loosen(const flexoid::Piece& p, std::span<const std::string_view> names);

/** The shape a rope's mesh has when what is at its end has opened (`PropCord.opens`). */
inline constexpr std::string_view OPEN = "open";
/** A rope's mesh as it is baked, straight, with the bones it is bent by (`cordBones`): two a vertex, or the last alone for what is past its end. And its `OPEN` shape, where that is one of the same mesh. */
game::GameArrays roped(const game::GameArrays& a, const props::PropCord& def, bool spread);

}  // namespace fx
