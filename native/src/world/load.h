#pragma once
#include "touch.h"

namespace fx::world {

/** Where a thing is taken hold of, in its own space, metres, and which way the handle runs there. */
struct Handle { Vec3 at, along; };
/** A thing that several carry: its handles, which way is up in it, and whether it hangs from them (a pail by its bail) and stays plumb whoever holds it higher. */
struct LoadOf { List<Handle> handles; Vec3 up{0, 1, 0}; bool hangs = false; };
/** What there is of the library's own things to carry between several: the four ends of the stretcher's poles (behind right and left, ahead right and left), and the bail of a pail, for two. */
LoadOf loadOf(const Str& prop);

/**
 * A thing between several who carry it: it is where their hands have it, all of them taken together, and then each hand goes to its own
 * handle. A tall one and a small one bear it aslant, one who goes ahead up a hill has it rise; however their steps go, nobody lets go.
 */
class Load {
 public:
  const LoadOf of;
  /** From the thing's own space to the scene's. */
  Mat4 matrix;
  /** How far each hand is from its handle after the last `update`, metres, by the number of the handle. */
  std::map<int, double> shortBy;

  explicit Load(LoadOf of);
  /** Somebody has a handle, by the number it has in `of.handles`: in a hand, or the pole on that shoulder with the hand on it; `weight` 0 to 1, how much it is theirs, which is how it is taken and let go. */
  Load& by(int handle, Flexoid& who, Hand hand, bool shoulder = false, double weight = 1);
  Load& leave(int handle);
  /** Somebody is no more: their handles are free. */
  void gone(const Flexoid* f);
  /** Finds where it is and sends the hands. Every frame, once all who carry it have been updated and are where they stand. */
  const Mat4& update();

 private:
  struct Bearer { Flexoid* who; Hand hand; bool shoulder; double weight; };
  std::map<int, Bearer> bearers;
  /** Its own axes as it is carried: x to the left of the way it goes, y up, z ahead. */
  Quat rest;
};

}  // namespace fx::world
