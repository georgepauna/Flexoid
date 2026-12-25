#pragma once
#include "base.h"

namespace fx::props {

/** Where everything is on the guns of `guns.cpp`, as numbers alone: the clips that work them read it too (`anim/view.cpp`). */
struct Gun {
  /** (TypeScript's `long`) */
  bool isLong = false;
  V3 muzzle{}, port{}, magazine{}, well{}, out{}, fore{}, handle{}, eye{}, butt{};
  Named<PropMove> moves;
};
/** How high the bore is over the grip, on the long guns. */
inline constexpr double Y = 0.07;
/** By their ids, in their order. */
const Named<Gun>& GUNS();
const List<GunId>& GUN_IDS();

/** Where the face of a breaching charge is from the fist on its handle, metres: against the door. */
inline constexpr double CHARGE_FACE = 0.072;

}  // namespace fx::props
