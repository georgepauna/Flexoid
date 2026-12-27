#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Blood lost, and what is done about it. The weak and the hurt are told apart by where the arms are: of the weak nothing is held, the
 * head and the arms hang and the knees give; the hurt hold themselves, an arm against the body and the head up. One who faints is not
 * thrown: the knees fold, they sit down on their heels and go over from there. And the cloth goes round: one's own arm, side and
 * thigh, and somebody else's.
 */
const Named<ClipDef>& WEAKNESS();
const Named<List<ClipMark>>& WEAKNESS_MARKS();

}  // namespace fx::anim
