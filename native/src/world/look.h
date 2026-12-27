#pragma once
#include "../figure.h"

namespace fx::world {

/**
 * A head that follows what is watched, laid over whatever plays: standing, on the move, in a blow, or lying, when it is turned about
 * the way the body lies. It goes 85 degrees to a side of the chest, 40 up and 46 down, and a chest that is asked to helps from 30 on.
 * What is behind is let go of. The eyes are `flexoid.expression().lookAt`'s: a head alone looks past whoever it is turned to.
 *
 *     Watcher eye(flexoid);
 *     eye.on = target;                            // a point in the scene, and it may move
 *     flexoid.update(dt);
 *     feet.update(dt);                            // a Planter before it
 *     eye.update(dt);
 */
class Watcher {
 public:
  /** What is watched, a point in the scene; none: the head goes back to its clip. */
  Opt<Vec3> on;
  /** How much the chest helps, 0 to 1. */
  double chest = 0;
  /** An `Aimer` or a `Pointer` has the trunk in this frame, and ran before: the chest is left to it, and only the head is turned. */
  bool over = false;
  /** How far the head is turned at this moment: to its left and down, degrees; and the chest to its left. */
  double yaw = 0, down = 0, chestYaw = 0;

  explicit Watcher(Figure& f) : f(f) {}

  /**
   * Looks somewhere else, or nowhere (none), over so many seconds: the eyes at once (`expression().lookAt(point, false, true)`), the head and the
   * neck a moment later, the chest last, and all of them there at the end of it. A point that only moves a little is the same look, so
   * it can be said every frame.
   */
  void turn(const Opt<Vec3>& to, double over);
  /** After `flexoid.update(dt)`, every frame. */
  void update(double dt);
  /** Gives the head and the chest back to the clip at once. */
  void release();

 private:
  Figure& f;
  /** The way the clip has the head, in the figure's own frame. */
  Opt<Quat> kept;
  bool lost = false;
  /** A look that is on its way, in the time it was given: from where the head and the chest were. */
  struct Way { double t, over, yaw, down, chest; };
  Opt<Way> way;
  double neck = 0;
};

}  // namespace fx::world
