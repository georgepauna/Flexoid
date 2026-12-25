#pragma once
#include "../three/math.h"

namespace fx {

/**
 * An upper arm's rotation in two: where it points (`swing`, which has no turn about the arm's own length) and half of
 * its turn about that length (`half`), so that `swing · half · half` is the rotation. The skin of the shoulder goes
 * with the first and the turn comes on along the upper arm (`TURN_BONES`).
 *
 * A turn is only known to a whole turn: this takes the one nearest to what an arm does where it points, the palm to
 * the front of an arm overhead (a quarter turn outwards against the T-pose) and to the back of one behind the body,
 * so the place where the two halves jump apart is where no shoulder goes. `right`: a right arm's bone.
 */
void armTurn(const Quat& upper, bool right, Quat& swing, Quat& half);

}  // namespace fx
