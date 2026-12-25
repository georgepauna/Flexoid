#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Where the rider is once in the saddle, from where they stood beside the horse, metres: the horse stands to their right
 * and looks the way they do, 1.3 m at the withers. The stirrup, from the same place.
 */
inline constexpr V3 MOUNTED = {-0.6, 0.36, 0};

const Named<ClipDef>& AFIELD();
const Named<List<ClipMark>>& AFIELD_MARKS();

}  // namespace fx::anim
