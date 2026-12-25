#pragma once
#include "../props/gundata.h"
#include "gait.h"

namespace fx::anim {

using props::GunId;

/** Where a thing is and how it is turned: a gun before the eyes, the grip point of a hand on it. Metres. */
struct Frame3 {
  Vec3 p;
  Quat q;
};

/** What of a gun the other hand goes to: `handOn("carbine", "fore")`. */
struct GunSpot {
  enum Name : uint8_t { fore, magazine, handle, shell } name = fore;
  constexpr GunSpot() = default;
  constexpr GunSpot(Name n) : name(n) {}
  /** (any other word is the magazine, as in TypeScript: `workGun` asks by the name of whatever part a hand has) */
  constexpr GunSpot(std::string_view w) : name(w == "fore" ? fore : w == "handle" ? handle : w == "shell" ? shell : magazine) {}
  constexpr GunSpot(const char* w) : GunSpot(std::string_view(w)) {}
  constexpr bool operator==(const GunSpot&) const = default;
};
/** Where the grip point of the other hand is on a gun, and how it is turned, for each of those: in the gun's own frame. A magazine in that hand lies in it the same way. */
Frame3 handOn(const GunId& id, GunSpot spot);
/** The gun a clip is played with (`Workplace.gun`): the carbine where nothing was said. */
GunId gunOf(const Pose& p);

/** How a frame is made, moved and gone through, and a hand put at one. */
namespace view {

/** A frame from its place, and the ways its +Z and (as nearly as may be) its +Y point. */
Frame3 fr(const V3& p, const V3& fwd = {0, 0, 1}, const V3& up = {0, 1, 0});
/** A frame that is given in another one. */
Frame3 on(const Frame3& a, const Frame3& b);
Frame3 moved(const Frame3& a, const V3& d, double k = 1);

struct Key { double t = 0; Frame3 frame; };
/** Through frames at their times: the place on one smooth curve, the turn from each to the next. */
Fn<Frame3(double t)> path(List<Key> keys);

/** The hand of that side with its grip point at a frame, for what is in it to lie so: before the eyes, in metres; or from the chest and square to the world ("body"), or from the floor under the figure. */
void hand(Pose& p, Hand side, const Frame3& f, const V3& elbow, double roll = 0, Space space = "view");

}  // namespace view

/** The moments of a reload: the hand on the old magazine, out, let go out of sight, the new one had, home; and for an empty gun the handle taken and let go. */
inline constexpr struct { double on = 0.42, out = 0.5, clear = 0.62, gone = 0.95, had = 1.05, at = 1.42, home = 1.56, grab = 1.98, back = 2.14, shut = 2.18, whole = 2.1, empty = 2.75; } RELOAD;
/** Where the face of a breaching charge meets the door in `ViewPlant`, from the eyes: to the left, up, ahead. */
inline constexpr V3 VIEW_DOOR = {-0.02, -0.1, 0.5};

const Named<ClipDef>& VIEW();
/** The moments of the view clips. */
const Named<List<ClipMark>>& VIEW_MARKS();

}  // namespace fx::anim
