#pragma once
#include "../figure.h"
#include "contact.h"

namespace fx { class Flexoid; }

namespace fx::world {

/** Plays a clip on whoever climbs or carries: a flexoid's own `play` where nothing else is said (a game that has something between the two, or a figure of its own, says so). It may give nothing back. */
using Play = Fn<ActionPtr(const Str& name, const StartOptions& opts)>;
/** A flexoid's own. */
Play playOf(Flexoid& f);

/**
 * Up and down a ladder with every hand and foot on a rung. The `Climb` clip gives the body; this says where the
 * character is, turns the clip by the height climbed (two rungs to a loop for a grown body, whatever the ladder's spacing) and takes
 * each hand and foot to the rung it is on, or on its way between two. Getting on is from the ground at the ladder's
 * foot, facing it; getting off at the top is a step from the last rungs onto the floor there, the hands on the rails.
 *
 *     LadderClimb climb(flexoid, ladder);
 *     climb.start();
 *     // each frame:
 *     climb.update(dt, up);                       // up: 1, 0 or -1
 *     root.position = climb.at; root.quaternion.setFromEuler({0, climb.yaw, 0});
 *     flexoid.update(dt);
 *     climb.pose();
 *     if (climb.done) ...                         // at the `top` or the `bottom`: it stands there, and is the game's again
 */
class LadderClimb {
 public:
  enum class End : uint8_t { top, bottom };
  Vec3 at;
  double yaw = 0;
  Opt<End> done;
  /** Metres a second up the ladder, at 1.75 m. */
  double speed = 0.42;
  /** The hands and feet that are on a rung, as contacts. */
  List<Contact> contacts;
  Ladder ladder;

  LadderClimb(Figure& f, const Ladder& ladder, Play play);
  LadderClimb(Flexoid& f, const Ladder& ladder);

  /** From the ground at the foot of the ladder. */
  void start();
  /** Before the flexoid's own `update`. `up`: 1 to climb, -1 to go down, 0 to stay where it is. */
  void update(double dt, double up);
  /** After the flexoid's own `update`: the hands and feet onto their rungs. */
  void pose();

 private:
  enum class Stage : uint8_t { on, climb, off, down };
  struct Rungs { double from, to, k; };

  Figure& f;
  Play play;
  double s = 0, w = 0, t = 0;
  Stage stage = Stage::on;
  ActionPtr action;

  double gap() const;
  double rungs() const;
  double high() const;
  void place();
  void finish(End where);
  Rungs rung(double phase, double reach) const;
};

/**
 * Onto a ledge, by its height against the body's: stepped onto (nothing to do here: walk, and a `Planter` puts the
 * feet on it), hopped onto off both hands (`ClimbUp`), pulled up onto (`Mantle`, from where the clip's feet are at the
 * ground), or jumped for, caught and pulled up onto. The clips are drawn for one height; the character is put where
 * the clip's ledge is the real one, so hands and feet end on it.
 *
 *     const Opt<LedgeWay> way = climb.start(ledge, root.position);   // none: out of reach; `step`: walk on
 *     // each frame while climb.way and not climb.done: update(dt), place the root, flexoid.update(dt), pose()
 */
class LedgeClimb {
 public:
  Vec3 at;
  double yaw = 0;
  bool done = false;
  Opt<LedgeWay> way;

  LedgeClimb(Figure& f, Play play);
  explicit LedgeClimb(Flexoid& f);

  /** `standing`: where the character stands, in front of the ledge. Gives how it will get up, or none if it is too high. */
  Opt<LedgeWay> start(const Ledge& ledge, const Vec3& standing);
  /** Before the flexoid's own `update`. */
  void update(double dt);
  /** After the flexoid's own `update`: on a thing higher or lower than `ClimbUp` was drawn for, the hands onto its real edge. */
  void pose();

 private:
  Figure& f;
  Play play;
  double t = 0;
  Vec3 from, foot, edge, in;
  double h = 0, t0 = 0;
  bool hung = false;
  ActionPtr action;

  void end(const Vec3& foot, double up, double ahead);
};

}  // namespace fx::world
