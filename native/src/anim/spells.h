#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Spells a game holds for as long as its rules say, beside the three forms of a cast (`parts.h`): a charge that is seen to grow in
 * three steps, over a gait too; one that is set down on a spot of the ground; a ward thrown up; and hands laid on somebody to mend them.
 * From across a field each is to be known by its outline: what is thrown at somebody goes out from the breast in one line, what
 * is set on the ground comes down from an arm held up like a flag, a ward leans back behind its hands, and one who mends is bent over
 * somebody.
 */
const Named<ClipDef>& SPELLS();
const Named<List<ClipMark>>& SPELLS_MARKS();

/** Where the one lies who is mended (on the back, `Fallen`), from the one who mends: metres at 1.75 m to the left and ahead, and turned so far to the left; the breast is straight ahead then. And where the one who mends kneels, from the one who lies. */
struct MendPlace { double left, ahead, yaw; };
inline constexpr MendPlace MENDED{0.559, 0.262, 130}, MENDS{0.5600219, -0.2598085, -130};
/** Standing before one who stands: as far, face to face. */
inline constexpr double STOOD = 0.66;
/** Down on both knees over somebody: `kneel` how far down, `lean` how far over them, `on` the hands on the breast, `w` a slow wave, `press` how far they sink with it. */
void mends(Pose& p, double kneel, double lean, double on, double w = 0, double press = 0);
/** The knees put down one after the other, and taken up again: `r` and `l` how far back each foot has gone, `on` the right one set out ahead to rise over. */
void knelt(Pose& p, double r, double l, double ry = 0, double ly = 0, double on = 0);
/** Before one who stands: a palm to the breast and the other under it, turned up; the head bowed over them. */
void lays(Pose& p, double on, double w = 0, double press = 0);

}  // namespace fx::anim
