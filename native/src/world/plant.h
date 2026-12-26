#pragma once
#include "../figure.h"
#include "contact.h"

namespace fx::world {

/**
 * Feet that stay where they are put. A clip is drawn on the spot for one speed over level ground; a game moves the
 * character at another, turns it, plays the clip faster, fades one gait into the next, and stands it on stairs. After
 * each `flexoid.update` this takes the legs the last of the way: a foot the clip has down is held to the place in the
 * scene where it came down, by its heel while that carries it and by the ball of the foot once the heel is up, and its
 * sole stays turned as it was put while the body turns over it: the thigh turns in its socket, then the ankle the little
 * it does, and only then the foot comes round, on its ball (or on the heel if the toes are up) with the rest of the sole
 * let up, never flat. The ground under each foot is found (`Terrain`) and the foot put on it: on steps wholly on a tread,
 * the nearest one a leg reaches, and on a slope with its sole laid to it. Over both the hips go along as evenly as over a
 * floor, at the height of the ground gone over of late; the knees give for the foot that is above that, and the heel of the
 * one behind comes up as far as the leg is short. A foot the clip has in the air is the clip's again
 * within a tenth of a second. A clip with no foot down (a swim, a hang) is left as it is.
 *
 *     Planter feet(flexoid, terrain);
 *     // each frame, once the character is placed in the scene:
 *     flexoid.update(dt);
 *     feet.update(dt);
 *
 * The character's root is taken to be upright and its `position.y` the floor the clip stands on. `on = false` hands the
 * legs back. It costs some five ground lookups a foot and two leg solves a frame, and no solves while both feet are where the clip has them.
 * (The figure is not copied: it has to outlive this. The terrain is.)
 */
class Planter {
 public:
  bool on = true;
  /** How far a foot may be held from where the clip has it before it is dragged along, in metres at 1.75 m. */
  double leash = 0.42;
  /** How far the hips are let down for a foot that is far off before it is dragged instead, in metres at 1.75 m. */
  double give = 0.09;
  /**
   * How far under the floor the clip stands on the ground may be and a foot still be put on it, in metres at 1.75 m.
   * Lower than that is no step down but a drop: a foot over it stays where the clip has it (in a leap over a gap, at an
   * edge), and whoever moves the character lets it fall.
   */
  double drop = 0.45;
  /** The flight the feet are being put on, if the game knows of one. They need not be told: each foot finds its own tread by the ground. */
  Opt<Stairs> stairs;
  /** The feet that are down, as contacts: for whoever wants to know (dust, sound, what a thing underfoot does). */
  List<Contact> contacts;
  /** How far the hips have been let down or raised over the clip's, metres. */
  double sink = 0;
  Terrain terrain;

  explicit Planter(Figure& f, const Terrain& terrain = FLAT());

  /** Lets go of everything: the next frame starts from where the clip has the feet (after the character was put somewhere else). */
  void reset();
  void update(double dt);

 private:
  using Part = Contact::Part;
  struct Foot {
    Side side = Side::L;
    std::array<Object3D*, 3> bones{};
    Object3D* toes = nullptr;
    /** Down, on which of its two points, and where in the scene that point is held. */
    bool down = false;
    Part pivot = Part::heel;
    Vec3 lock;
    /** How far the foot is from where the clip has it: held there while it is down, let go of once it is up. */
    Vec3 off;
    /** The ground under it above the floor the clip was drawn on. */
    double lift = 0;
    Vec3 ease;
    /** Where its ball and its heel were left a frame ago, and how far the sole is turned from where the clip has it. */
    Vec3 ballAt, heelAt;
    double twist = 0;
    /** The leg has no more turn to give and the foot is coming round on the point it stands on, the other end of the sole let up: 0 to 1. */
    double spin = 0;
    /** How the sole is laid over from level: to the slope it stands on, or is coming down on. */
    Quat tilt;
    /** Seconds since it came down. */
    double since = INF;
    /** Its leg has run out with the sole flat, on ground that is not level: it goes on over the ball. */
    bool isShort = false;
    /** On ground that is not the clip's level floor. */
    bool rough = false;
    /** Pushed off further than the clip does, the leg being too short for the place it stands on behind the body: the heel up by so much more, radians. */
    double push = 0;
    /** From the ankle to the point the foot is held by. */
    Vec3 arm;
    /** A foot let up to be put down again nearer the body: seconds left of that, and where it goes. */
    double shuffle = 0;
    /** Where the clip had the point, in the body's own frame, a frame ago: whether the clip itself is moving the foot. */
    Vec3 was;
    /** The turn of the body when the foot came down: what it has turned since, the sole has not. */
    double yaw = 0;
    /** How the clip moved the point over the floor while it stood on it, in the body's own frame, metres a second. */
    Vec3 vel;
    /** The clip has begun to swing it forward though the toes still skim the floor: it is not held. */
    bool swing = false;
    /** It has left uneven ground and the clip still has its toes on the floor: it does not come down there again. */
    bool left = false;
    /** Where the clip had the ankle, the same way. */
    Vec3 ankle;
    /** Which point `was` is of, and whether it is of the frame before (not of a body just put here). */
    Part point = Part::heel;
    bool known = false;
    /** How far it is lifted clear of the floor while it is let go with the toes still on it. */
    double rise = 0;
  };

  Figure& f;
  std::array<Foot, 2> feet;
  Object3D* hips;
  bool touched = false;
  /** How far each leg reaches. */
  V2 reach{1, 1};
  double yaw = 0;
  /** How high the ground is that the hips go by, over the floor of the clip. */
  double even = 0;
  /** Where the body stood when the feet were last decided. */
  Vec3 stood;

  Opt<V2> tread(const Vec3& at, const Vec3& way, double back, double fore, double floor, double lift) const;
  Quat slope(const Vec3& heel, const Vec3& ball, double y) const;
  Vec3 heel(const Vec3& ankle, const Vec3& ball) const;
};

}  // namespace fx::world
