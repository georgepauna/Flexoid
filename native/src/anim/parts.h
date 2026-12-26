#pragma once
#include "gait.h"

namespace fx::anim {

/**
 * Big blows, shots and spells in three parts, for a game that warns of them: `…Ready` winds up, `…Hold` stays wound up, alive, for
 * as long as the rules say, `…Strike` (a spell's `…Release`) lets go and recovers. All three meet in one pose, the one that is held,
 * and that pose is what somebody reads from across a field: no two of them are alike. What the blow does is in `ClipInfo.blow`.
 */
const Named<ClipDef>& PARTS();
/** Where the whole blows are cut: what they do, and have in hand, is their parts' so many seconds later. */
const Named<double>& CUT_AT();
const Named<List<ClipMark>>& PARTS_MARKS();

struct Cut {
  Str label;
  /** The whole blow. */
  const ClipDef& of;
  /** Seconds of the winding up, and where in the whole that is meanwhile. */
  double ready = 0;
  Fn<double(double)> at;
  /** Where in the whole the strike goes on, for how long, and how long the held pose takes to go over into it. */
  double from = 0;
  double blend = 0;
  BlowInfo blow;
  /** The pose that is held. Its feet are where the whole has them at `from`. */
  Fn<void(Pose&)> wound;
};
/** A blow in its three parts. */
Named<ClipDef> inThree(const Str& name, const Cut& c);

}  // namespace fx::anim
