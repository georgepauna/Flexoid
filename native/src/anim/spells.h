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

/** The knees put down one after the other, and taken up again: `r` and `l` how far back each foot has gone, `on` the right one set out ahead to rise over. */
void knelt(Pose& p, double r, double l, double ry = 0, double ly = 0, double on = 0);

}  // namespace fx::anim
