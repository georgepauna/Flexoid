#pragma once
#include "../figure.h"

namespace fx::world {

/**
 * A gun held on its target whatever the legs do: the whole of a body above the hips, arms, gun and head as the clip has
 * them on each other, is turned at the waist until the barrel points where it is told. Laid over `AimGun` (or any clip
 * that has a gun in its hands), standing or as a gesture over a gait, it takes out what the hips put into the barrel and
 * puts in the target:
 *
 *     go.update(dt, speed);                       // Locomotion: Walk, Sneak, StrafeLeft …
 *     flexoid.gesture("AimGun");                  // once: the arms, the trunk and the head over the gait
 *     Aimer aim(flexoid);                         // once
 *     flexoid.update(dt);
 *     aim.yaw = …; aim.pitch = …;                 // every frame: degrees to the figure's left, and up
 *     aim.update();
 *     feet.update(dt);                            // a Planter after it, as ever
 *
 * The barrel is then on that line exactly while the waist can follow: 40 degrees up, 60 down, 60 to the left and 15 to the right of where
 * the figure faces (it stands with its left side ahead). Past that it stops where a back stops, and `shortBy` says by how
 * much it misses: turn the figure itself towards what it aims at, as the legs of a gait want anyway.
 */
class Aimer {
 public:
  /** Where the barrel points, degrees from where the figure faces: to its left, and up. */
  double yaw = 0, pitch = 0;
  /** Leant out of cover: degrees over to its left (minus: to its right), about the line of the barrel, which stays on its target. 25 is far out. */
  double lean = 0;
  /** How much of it is laid on, 0 to 1: for easing it in and out with the gesture under it. */
  double weight = 1;
  /** By how many degrees the barrel missed what was asked, after the last `update`. */
  double shortBy = 0;

  /** `hand`: the one that has the gun (`Hand::L` for a left-hander). */
  explicit Aimer(Figure& f, Hand hand = Hand::R) : f(f), hand(hand) {}

  /** After `flexoid.update(dt)`, every frame. */
  void update();
  /** Gives the trunk back to the clip. */
  void release();

 private:
  Figure& f;
  Hand hand;
};

}  // namespace fx::world
