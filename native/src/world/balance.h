#pragma once
#include "contact.h"

namespace fx::world {

/** What a body does about a blow or a landing, for the game to act on. */
struct Upset {
  /**
   * `lean`: taken standing: nothing to play, the trunk gives and comes back (`tilt`).
   * `step`: a step or two to catch it: `clip` is the flinch that suits where it landed and where it came from
   * (`mirror`: played the other way round); the body is carried along by `push` meanwhile.
   * `fall`: off its feet: hand the body to a rag doll with this `velocity`, the blow having landed on `bone`. `out`: seconds it lies before it tries to rise.
   */
  enum class Kind : uint8_t { lean, step, fall } kind = Kind::lean;
  Str clip = {};
  Opt<bool> mirror = {};
  Vec3 dir = {};
  Vec3 velocity = {};
  Bone bone = Hips;
  double out = 0;
};

/** How a drop is landed. */
enum class Landing : uint8_t { none, knees, roll, down };

struct BalancerOptions {
  /** The body's height in metres, and its mass in kilograms (default: 70 kg at 1.75 m, going with the square of the height). */
  double height = 1.75;
  Opt<double> mass = {};
};

/**
 * A body keeping its feet, or not. Every blow (`hit`, a `Contact` with a `blow`) and every steady shove (`shove`: wind)
 * adds to `push`, the speed the weight has been given and has not yet caught. A little is taken standing: the trunk
 * goes with it and comes back (`tilt`). More than the ankles hold takes steps: the body is carried along by `push`
 * while it dies away, and the game plays a flinch. More than steps can catch, or the legs taken from under it, and it
 * is down: a rag doll's business, with `rise` when it has lain long enough. A landing is the same question asked of a
 * drop (`land`). It moves nothing and plays nothing itself: it says what happens and the game does it.
 */
class Balancer : public Balance {
 public:
  /** Seconds it still lies before it can try to get up. */
  double out = 0;
  const double height, mass;

  explicit Balancer(const BalancerOptions& o);

  /** The speeds (m/s of the weight) up to which a push is taken standing, and up to which steps catch it. */
  struct Limits { double stand, step; };
  Limits limits() const { return {0.55 * k, 2.1 * k}; }

  /**
   * A blow. `braced`: 0..1, how set the body was for it (standing square and still 1; in the air or mid-stride 0),
   * which is worth a third on both limits. `facing`: the body's turn about Y (radians, +Z at 0), so that the steps go
   * the way it is thrown: back (`Stagger`), forward (`Stumble`) or aside (`StaggerSide`). None while it is already down.
   */
  Opt<Upset> hit(const Contact& c, double braced = 0.5, Opt<double> facing = {});
  /** A steady shove (a wind), metres a second squared, over `dt`: leaned against until it is too much. */
  void shove(const Vec3& accel, double dt);
  /**
   * A drop of `drop` metres met at `speed` over the ground: nothing to speak of, taken in the knees, rolled out of, or
   * too much (down, with `out` set). A roll takes a harder landing than standing legs do.
   */
  Landing land(double drop, double speed);
  /** How hard a drop is met, metres a second. */
  static double impact(double drop);

  /** It is on the ground and limp; `rise` once `out` has run down and it lies still; `up` when it stands again. */
  void down();
  bool canRise() const { return state == State::limp && out <= 0; }
  void rise() { state = State::rising; }
  void up();

  /**
   * Each frame. Gives the speed the body is carried at by what it has not caught (add it to the root's own), and
   * whether the push has just grown past standing (true: play a catch step, as after a `step`).
   */
  struct Moved { Vec3 carry; bool stepped = false; };
  Moved update(double dt);

  /** How the trunk shows it, degrees, for a body facing `yaw` (radians, +Z at 0): backwards, and to its left. */
  struct Tilt { double back, aside; };
  Tilt tilt(double yaw) const;

 private:
  /** (a smaller body is put off its feet by less) */
  double k;
};

}  // namespace fx::world
