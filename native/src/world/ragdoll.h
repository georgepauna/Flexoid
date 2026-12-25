#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/math.h"

namespace fx { class Flexoid; }

namespace fx::world {

struct Terrain;  // contact.h, which includes this file for what is solid

/**
 * A thing the doll lies against and on: a box (`size`, turned `yaw` about Y) or, where no size is said, an upright
 * cylinder (another flexoid's room, a post: `radius` and `height`). `at` is the middle of its base, in the scene.
 */
struct Solid {
  Vec3 at;
  Opt<Vec3> size = {};
  double yaw = 0;
  double radius = 0, height = 0;
  /** How high it is, whichever it is. */
  double tall() const { return size ? size->y : height; }
};
/**
 * What is solid, each of it one thing that stays the same thing: whoever moves it moves it for all who have it, and
 * whoever keeps out of it knows it again in the next frame. `solids({{.at = {0, 0, 1}, .size = Vec3(1.2, 0.75, 0.8)}})`
 */
using Solids = List<std::shared_ptr<Solid>>;
inline Solids solids(std::initializer_list<Solid> all) {
  Solids out;
  for (const Solid& s : all) out.push_back(std::make_shared<Solid>(s));
  return out;
}

/** What hit a body: the bone it hit, which way it was going and how fast. */
struct Blow {
  Bone bone = Chest;
  Vec3 dir;
  double speed = 0;
};
/** `Ragdoll::start`. */
struct FallOptions {
  /** Metres a second, the whole body's: what it was thrown or was falling with. */
  Opt<Vec3> velocity = {};
  Opt<Blow> blow = {};
};
/** `Ragdoll::lies`. */
struct Lying {
  enum On : uint8_t { back, front } on = back;
  Vec3 at;
  double yaw = 0;
  Str clip;
};

/**
 * A flexoid gone limp: knocked out, thrown, dropped. A set of points on the joints, held to each other by sticks,
 * falls under gravity onto the terrain, and the bones are turned after them. A limp body still has a skeleton: every
 * step the bones are laid on the points as far as each joint goes (`JOINT_LIMITS`: a back that bends so far, a hip, a
 * knee that is a hinge, an ankle), and the points are drawn to where that skeleton has its joints, so that the body
 * settles into a heap a body can make.
 *
 *   Ragdoll doll(flexoid, terrain);
 *   // each frame, after flexoid.update(dt):
 *   doll.update(dt);
 *   // knocked out:
 *   doll.start({.blow = Blow{.bone = Head, .dir = dir, .speed = 5}});
 *   // and when it is to get up (best once `doll.atRest()`):
 *   const Lying down = doll.lies();
 *   flexoid.object->position = down.at, flexoid.object->quaternion.setFromEuler({0, down.yaw, 0});
 *   flexoid.play(down.clip, {{.fade = 0}});
 *   doll.release(0.35);
 *
 * While it is `active` the doll has every bone of the body; nothing else that poses bones at run time (a `Planter`,
 * a `Balancer`, `stepTo`) should run. `update` must be called every frame while it is not active as well: how the
 * joints moved over the last frame is what the doll starts with. The same start and the same frame times give the same
 * fall. The flexoid has to stay where it is for as long as its doll is there; the terrain is copied.
 */
class Ragdoll {
 public:
  /** The points of the doll: each on a joint of the rig, the head's in the middle of the head. */
  static constexpr int COUNT = 18;
  template <class T> using Each = std::array<T, COUNT>;

  /** Where the points are, in the scene (for a debug view, or to hit the doll again); `radius` is the ball's, in the scene's metres. */
  struct Point { Bone bone = Hips; Vec3 at; double radius = 0; };
  Each<Point> points;
  /**
   * What else is solid, besides the terrain: the game's to set, and to keep where the things are (a crate that is
   * pushed, someone who walks). Points are put out of them by the shortest way and rubbed on them as on the ground.
   */
  Solids solids;

  /** (without a terrain: on level ground at 0) */
  explicit Ragdoll(Flexoid& flex);
  Ragdoll(Flexoid& flex, const Terrain& terrain);

  /** The doll has the body: from `start` until a `release` has run out. */
  bool active() const { return state != State::off; }
  /** It has lain still for a moment and is no longer moved. */
  bool atRest() const { return state != State::off && frozen; }

  /**
   * Lets the body go. It starts from the pose it is in, moving as the pose moved over the last frame (so `update` must
   * have been called then), with `velocity` (m/s, the whole body's: what it was thrown or was falling with) and the
   * `blow` on top: `speed` along `dir` at the point nearest `bone`, a third of it everywhere else. A blow harder than a
   * body takes without coming apart is cut down.
   */
  void start(const FallOptions& opts = {});
  /** Call each frame, after the flexoid's own `update`. */
  void update(double dt);
  /**
   * How it lies, for getting up: on its `back` or its `front`, the clip that gets up from that, and where the game
   * should put the flexoid (`at` for its object's place, `yaw` for its turn about Y, radians) so that the clip's first
   * frame lies over the doll.
   */
  Lying lies();
  /**
   * Gives the body back to its clip over `fade` seconds. Before it the game has put the flexoid where `lies()` said and
   * started the clip (`play(clip, {{.fade = 0}})`); the doll stays where it lay, and each bone goes from there to what the
   * clip makes of it. Go on calling `update`.
   */
  void release(double fade = 0.35);

 private:
  enum class State : uint8_t { off, on, out };
  enum class Hinge : uint8_t { knee, elbow };
  /** Two points, and the length between them that is held. */
  struct Stick { int i, j; double len; };
  struct Pin { int i, to; };

  Flexoid& flex;
  std::shared_ptr<const Terrain> terrain;
  /** Points that are no longer there (past a stump), each held on the point that is the stump's end. */
  List<Pin> pins;
  /** Per leg: 0 whole, 1 cut below the knee, 2 above it. */
  std::array<int, 2> cut{};
  double speed = 0;
  /** Per point: where it was last clear of every wall (x and z; y is 1 once there is such a place). */
  Each<Vec3> free;
  double tipped = 0, toppled = 0;
  /** It has come to a halt sitting up, and for how long it has been let down from there. */
  bool sits = false;
  double bowed = 0;
  Each<Vec3> prev, was, seen;
  double seenDt = 0;
  Each<double> w{}, size{};
  Doubles rest;
  List<Stick> least;
  /** By bone: its turn as the pose had it when it was let go, as the clip has it, and in the scene. */
  std::array<Quat, BONE_COUNT> local, clip, turned;
  /** The axis an elbow or a knee folds on, in its upper bone: the rig's own. */
  std::array<Vec3, 4> hinge{Vec3(0, -1, 0), Vec3(0, 1, 0), Vec3(1, 0, 0), Vec3(1, 0, 0)};
  /** How far each forearm is turned about itself (it has no point to say), as the pose had it, degrees. */
  std::array<double, 2> fore{};
  /** Points that are not where their bone's joint is (drawn in to a stump): the skeleton says nothing of them. */
  Each<bool> shortened{};
  Each<Vec3> joints, from, pull;
  Quat pelvis0, chest0;
  Vec3 headAt, hipsClip;
  double s = 1;
  State state = State::off;
  bool frozen = false;
  double left = 0, age = 0, still = 0, fade = 0, faded = 0;
  /** How far the limb `rolled` last laid is folded at its middle joint, degrees. */
  double bend = 0;

  void read(Each<Vec3>& out);
  void stumps();
  void pinned();
  bool tip();
  void frames(Quat& pelvis, Quat& chest) const;
  void step();
  double energy() const;
  void contacts(bool walls, bool rub = true);
  void wall(int i);
  void keepOut(int i, const Solid& solid);
  void hold(int i, int j, double len, double hard, bool least);
  void fold(int i, int j, int k, const Vec3& toward);
  void outOf(int i, int i0, int i1, double r);
  Quat& aim(Bone bone, const Vec3& child, const Vec3& to);
  void put(Bone bone);
  void keep();
  void give();
  void pose();
  void settle();
  void drawn(const List<int>& ids, int from, int root, int last = -1);
  void turns();
  struct Bent { Quat bent, tilt; };
  Bent hinged(Bone upper, Bone lower, const Vec3& child, const Vec3& to, const Vec3& axis, Hinge joint);
  Quat& rolled(Bone upper, const Vec3& child, const Vec3& from, const Vec3& mid, const Vec3& tip, const Vec3& hinge, const Vec3* toes = nullptr);
};

}  // namespace fx::world
