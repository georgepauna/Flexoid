#pragma once
#include "climb.h"
#include "contact.h"

namespace fx::world {

/**
 * A thing picked up and carried, by its size and weight against the body's (`carryWay`): a small one in one hand (the
 * `PickUp` clip, then held as anything is held), a box in both arms in front, a big one hugged to the chest (the
 * `Lift` clip, then the arms of `Carry` laid over whatever the legs do, the hands taken to the thing's own sides). The
 * heavier it is the further the trunk leans back from it (or away from it, in one hand). What the legs make of the
 * load is not done here: give `stride()` to a `Locomotion`, keep the speed under `pace()` times a walk, and let a
 * `Planter` hold the feet; a load is put on and taken off in a moment, so it is laid over the gaits at run time, where
 * a body's own build (`Manner`) is baked into them once.
 *
 *     carrier.take(object, {.size = size, .mass = mass, .at = at, .yaw = yaw});   // standing in front of it
 *     // each frame: carrier.update(dt); flexoid.update(dt); feet.update(dt); carrier.pose();
 *     carrier.put();                                                  // down in front of the feet
 */
class Carrier {
 public:
  Opt<CarryWay> way;
  /** How hard the load is on the one who carries it, 0..1. */
  double load = 0;
  /** What is in the arms or on its way there or back; null with empty hands. */
  std::shared_ptr<Object3D> thing;
  /** In the middle of picking up or putting down: the feet should stay where they are. */
  bool busy = false;
  /** Degrees the trunk leans back for some other reason (forward, under 0: going up stairs): added to what the load asks. */
  double lean = 0;
  /** And to its left, the same way (a shove taken standing). */
  double aside = 0;

  explicit Carrier(Flexoid& f, Play play = {});

  /** How much of its stride the body takes under the load, and how much of a walk's speed it makes at most (over 1: it can still jog). */
  double stride() const;
  double pace() const;

  /**
   * Where to stand to take a thing from the side one is on, and which way to face: square to the nearest of its four
   * sides as seen from `from`, its near side ahead of the feet by what the lift needs.
   */
  struct Stand { Vec3 at; double yaw = 0; };
  static Stand stand(const Carryable& what, const Vec3& from, double height);

  /**
   * Pick a thing up from where it lies; the character stands facing it (`Carrier::stand` says where). It is taken from
   * the side the character is on: turned only as far as squares it to the body, never round. `object` is what is moved.
   */
  CarryWay take(std::shared_ptr<Object3D> object, const Carryable& what);
  /** Put it down in front of the feet. */
  void put();
  /** Let go of it where it is (knocked out of the arms): it is the game's again. */
  std::shared_ptr<Object3D> drop();
  /** Before the flexoid's own `update`. Gives true in the frame the thing is set down and let go of. */
  bool update(double dt);
  /** After the flexoid's own `update` (and the feet's): the thing where the arms have it, the hands on it, the trunk leaning from it. */
  void pose();

 private:
  enum class Stage : uint8_t { up, held, down };

  Flexoid& f;
  Play play;
  bool leant = false;
  Carryable what;
  ActionPtr action;
  Stage stage = Stage::held;
  Vec3 floor;
  Quat turn;
  bool held = false;
  /** What the fist closes on: the thing itself hangs under the hand, as a weight does. */
  std::shared_ptr<Object3D> fist = std::make_shared<Object3D>();
  /** How the thing lies to the body that took it: turned by this many quarters from square on, and its size as the body sees it (across, high, deep). */
  double quarter = 0;
  Vec3 size;
  /** Where round the line from shoulder to wrist each elbow is, radians from where it hangs by itself. */
  anim::PerHand<double> elbow{};
  /** How far each hand has been moved along the side towards its shoulder, 0..4. */
  anim::PerHand<double> along{};
  /** Too wide for a hand on either side with the elbows clear of it: it lies on the forearms instead, the palms up under it. */
  bool under = false;

  void clear();
  void settle(Object3D& thing);
  void spot();
};

}  // namespace fx::world
