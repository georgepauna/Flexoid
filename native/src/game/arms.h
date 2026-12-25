#pragma once
#include "bake.h"

namespace fx::game {

/**
 * A build of the two arms alone (`GameOptions.only: "arms"`): what the one who plays sees of their own figure. The
 * pieces are the figure's own, sleeves, gloves and what is on the wrists, cut across the upper arm and closed there,
 * on the figure's whole skeleton: clips, grips, `hold` and `clipsFrom` know no difference.
 */

/** How far down the upper arm the cut is, from the shoulder's joint to the elbow's. */
inline constexpr double ARM_CUT = 0.15;

/** The pieces with only what is on an arm past its cut. What comes over the shoulder from the trunk (a cape, a strap) is not of the arm and goes; a thing that is out stays, in its own frame. The geometries given lose the triangles that go. */
List<GamePiece> armPieces(const List<GamePiece>& pieces, const Doubles& joints);

/** The baked arms cut clean across and closed: a build of whole triangles ends in a ragged edge, and an open sleeve shows its inside. */
GameData closeArms(GameData d, const Doubles& joints);

}  // namespace fx::game
