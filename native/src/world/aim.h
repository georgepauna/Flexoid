#pragma once
#include "../Flexoid.h"

namespace fx::world {

/**
 * What of a body is turned to aim: `barrel`, the trunk, until what is in the hand points along the line itself; `trunk`, the trunk by as
 * much as the line is off straight ahead, with both hands on one thing (a bow, a long hammer); `L`, `R`, `both`, the arm that throws,
 * casts or strikes, half of it from the trunk and the rest at the shoulder.
 */
enum class AimWay { barrel, trunk, L, R, both };
/** Degrees to the left of straight ahead, and up. */
struct AimLine { double yaw = 0, pitch = 0; };

/** Where an arm points at the moment it sends something off, from its shoulder to its hand. Anything else is taken to go straight ahead. */
const Named<AimLine>& AIM_LINES();
/** How a clip is aimed; none for one that sends nothing off and strikes nothing with a hand. */
Opt<AimWay> aimWay(const Str& clip);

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
  /** What is turned; and for all but the barrel, where that points by itself (`AIM_LINES`). */
  AimWay way = AimWay::barrel;
  AimLine line;
  /** How much the arm goes by where it points itself and not by `line`, 0 to 1: at the moment of a throw it is on the line asked for however a gait has the chest under it. */
  double home = 0;
  /** The hand that has the gun. */
  Hand hand;

  /** `hand`: the one that has the gun (`Hand::L` for a left-hander). */
  explicit Aimer(Figure& f, Hand hand = Hand::R) : hand(hand), f(f) {}

  /** After `flexoid.update(dt)`, every frame. */
  void update();
  /** Gives the trunk back to the clip. */
  void release();

 private:
  Figure& f;
};

/**
 * What a body sends off, or strikes with, aimed at a point or by two angles, whatever clip has it: a crossbow, a bow, a spell, a thrown
 * stone, a blow. Which clip is playing or laid over says how (`aimWay`), and a clip that has nothing to aim is left as it is:
 * an aim can stay set all through a fight.
 *
 *     Pointer aim(flexoid);
 *     aim.at = target;                            // a point in the scene, and it may move; or aim.yaw = …, aim.pitch = …, aim.on = true
 *     flexoid.update(dt);
 *     aim.update(dt);
 */
class Pointer {
 public:
  /** What is aimed at, a point in the scene; none: `yaw` and `pitch` say where, while `on`. */
  Opt<Vec3> at;
  bool on = false;
  /** Degrees to the left of where the figure faces, and up from the level. With a point given, what that comes to. */
  double yaw = 0, pitch = 0;
  /** What does it. */
  Aimer aimer;

  explicit Pointer(Flexoid& f) : aimer(f), f(f) { aimer.weight = 0; }

  /** By how many degrees the body fell short of what was asked, after the last `update`. */
  double shortBy() const { return aimer.shortBy; }
  /** After `flexoid.update(dt)`, every frame. */
  void update(double dt);
  /** Gives the trunk and the arms back to the clip at once. */
  void release();

 private:
  Vec3 origin() const;

  Flexoid& f;
  Opt<AimWay> way;
  bool lost = false;
  /** Where the line begins, in the figure's own frame: the grip, or the shoulder. (It moves with the trunk: the last frame's is this one's.) */
  Vec3 start;
};

}  // namespace fx::world
