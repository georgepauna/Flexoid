// A mesh of a game build as a renderer for games draws it (docs/NATIVE.md, "What there is to draw"): 32 bytes a vertex where
// the arrays have 47, in two runs. The first is all that a shadow wants: where a vertex is and which bones it hangs on. The
// second is how it looks. What is made is the build's own arrays (`game/`); here they are only written down smaller.
#pragma once
#include <span>

#include "../include/flexoid.h"
#include "game/data.h"

namespace fx {

/** The arrays of a mesh, packed. `kind`: what `Piece::kind` says. `names`: every shape a face can have, in the order they are numbered by. */
flexoid::Piece tight(const game::GameArrays& a, std::string_view kind, std::span<const std::string_view> names);

}  // namespace fx
