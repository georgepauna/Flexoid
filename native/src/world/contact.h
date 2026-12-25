#pragma once
#include "../base.h"
#include "../core/bones.h"
#include "../three/math.h"
#include "ragdoll.h"  // Solid, Solids

namespace fx {
struct Object3D;
}

namespace fx::world {

/** Things of the scene that do not count for an answer: whoever asks, and what it carries. */
using Skip = List<Object3D*>;

/**
 * Which part of a bone touches: the `Heel` or the `Ball` of a foot, the `Grip` of a hand (the middle of the fist) or its `Palm`,
 * the `Tip` of what the bone carries or ends in (a cane, a crutch, a peg). `Joint`: the bone's own joint.
 */
enum class Part : uint8_t { Joint, Heel, Ball, Grip, Palm, Tip };
/**
 * What a touch holds the bone to. `Pin`: the point stays where it is and the bone may turn about it (a heel or a
 * ball on the ground, a fist round a rung). `Fix`: no turning either (a foot flat on a tread). `Slide`: free along
 * `along` (a hand running up a rail). `Nothing`: nothing is held, it only pushes.
 */
enum class Holds : uint8_t { Nothing, Pin, Fix, Slide };
/**
 * One touch between a body and something else, whichever of the two brought it about. A foot on a tread, a hand on a
 * rung, a crutch on the floor, a bar in the chest and another flexoid's shoulder are all this record with different
 * fields filled: what the body does to the world is a contact that `holds`, what the world does to the body is one
 * with a `blow`, and many are both (a hand pressed on a ledge that is moving).
 */
struct Contact {
  /** The bone that touches, and which of it. */
  Bone bone = Hips;
  Part part = Part::Joint;
  /** Where, in the scene, and which way the surface faces there. */
  Vec3 at;
  Opt<Vec3> normal = {};
  Holds holds = Holds::Nothing;
  Opt<Vec3> along = {};
  /** How much of the hold is in force, 0..1: a hold is eased in and out. */
  double weight = 1;
  /** What it does to the body: which way the thing was going, how fast (m/s) and how much of it there is (kg; `INF` for the world itself). */
  struct Blow { Vec3 dir; double speed = 0, mass = 0; };
  Opt<Blow> blow = {};
  /** What is touched, for whoever reads the record: a thing of the game's, another flexoid. */
  void* by = nullptr;
};

/** Steps up a slope: `origin` is the foot of the first riser at the middle of its width, `dir` the way up (level, unit length). */
struct Stairs {
  Vec3 origin, dir;
  double rise = 0, run = 0;
  int count = 0;
  double width = 0;
};
/** A ladder: `base` is the ground under the middle of its rungs, `facing` the way a climber looks (level, unit length), the first rung `first` above the base and one every `spacing` up to `top`. */
struct Ladder {
  Vec3 base, facing;
  double top = 0, spacing = 0, first = 0;
  /** Between the rails, and how far above the top the rails go on (hands may hold them there). */
  double width = 0;
  Opt<double> over = {};
};
/** The edge of something that can be got up onto: from `a` to `b` at the height of its top, `inward` the level way onto it, with `depth` of floor behind the edge. */
struct Ledge {
  Vec3 a, b, inward;
  double depth = 0;
};
/** A thing that can be picked up and carried: its box (width, height, depth), its mass in kilograms, where its middle is and how it is turned. */
struct Carryable {
  Vec3 size;
  double mass = 0;
  Vec3 at;
  double yaw = 0;
  /** A handle on top (a pail, a case): it is carried in one hand by that, whatever its size. */
  bool handle = false;
  /** Whose it is, for the game. */
  void* thing = nullptr;
};
using Affordance = std::variant<Stairs, Ladder, Ledge, Carryable>;

/** A box in the scene turned any way: its middle, its size and its turn. What a thing in a hand takes up. */
struct Box {
  Vec3 at, size;
  Quat turn;
};
/** What a box ran into, or is in: how far along its way it got (0..1), how deep it is in, the way out, and what it met. */
struct Hit {
  double t = 0, depth = 0;
  Vec3 normal;
  void* by = nullptr;
};

/**
 * What a flexoid can ask of the world it is in. A game gives an object with these; the library keeps none of its own.
 * Lengths are metres in the scene. Only `ground` has to be there; whoever asks one of the others looks first whether it is.
 */
struct Terrain {
  /**
   * How high the ground is at a place. `from` is the height the asker is at: a floor more than a step above that is a
   * wall, not ground. `INF` where nobody in particular asks.
   */
  Fn<double(double x, double z, double from)> ground;
  /** How the ground itself is moving there (a belt, a turning floor), metres a second: what stands on it is carried along. */
  Fn<Vec3(double x, double y, double z)> motion = {};
  /** What can be climbed, got onto or picked up within `reach` of a point. */
  Fn<List<Affordance>(const Vec3& at, double reach)> near = {};
  /**
   * What nobody walks through, as it stands now: the same objects on every call, moved where what they are on has
   * moved (`solidWorld` gives this). Not what is on anything in `skip` (whoever asks, and what it carries).
   */
  Fn<Solids(const Skip& skip)> solids = {};
  /**
   * The first thing a box meets on the straight way from where it is to `to` (its middle there), not turning: a
   * thing in a hand on its way. None where nothing is in the way. What is in `skip`, or on it, does not count.
   */
  Fn<Opt<Hit>(const Box& box, const Vec3& to, const Skip& skip)> sweep = {};
  /** How deep a box is in what it is in, and the shortest way out of it: none where it is clear. */
  Fn<Opt<Hit>(const Box& box, const Skip& skip)> overlap = {};
};

/** Level ground at 0 with nothing on it. */
const Terrain& FLAT();

// ---- stairs ---------------------------------------------------------------------------------------

/** How far up a flight a point is, along it and across it (metres from the foot of the first riser and from the middle). */
struct AlongAcross { double along, across; };
AlongAcross alongStairs(const Stairs& s, double x, double z);
/** The height of the tread under a point, or -INF off the flight. Before the first riser it is the floor the flight stands on. */
double stairsGround(const Stairs& s, double x, double z);
/** The line the body goes up: through the noses of the treads, so the hips rise steadily while the feet go up in steps. */
double stairsSlope(const Stairs& s, double x, double z);
/**
 * Where a foot that would come down at a point should come down instead, to be wholly on a tread: moved along the
 * flight so that `heel` behind the point and `toe` ahead of it are both on one tread (the nearest that will have it).
 * Off the flight the point is given back as it is.
 */
struct Spot { double x = 0, z = 0; };
Spot onTread(const Stairs& s, double x, double z, double heel, double toe);

// ---- ladders --------------------------------------------------------------------------------------

/** The height of a ladder's rung, counted from 0 at the lowest, and the number of the rung nearest a height. */
double rungHeight(const Ladder& l, double i);
int rungNear(const Ladder& l, double y);
/** A point on a rung: `side` metres to the climber's left of its middle. */
Vec3 onRung(const Ladder& l, double i, double side);

// ---- ledges ---------------------------------------------------------------------------------------

/** How a ledge of a given height is got onto by a body of a given height. */
enum class LedgeWay : uint8_t { Step, Vault, Mantle, Hang };
/** A kerb is stepped onto, a table climbed with a hand and a knee, a wall as high as the chest pulled up onto, and anything up to a jump's reach caught and hung from first. None: out of reach. */
Opt<LedgeWay> ledgeWay(double height, double body);

// ---- carrying -------------------------------------------------------------------------------------

/** How a thing is carried. */
enum class CarryWay : uint8_t { Hand, Arms, Hug };
struct Carried { CarryWay way = CarryWay::Hand; double load = 0; };
/**
 * By its size and weight against the body's: a small light thing (or one with a handle) in one hand, a box in both
 * arms in front, a thing too wide or deep for that hugged against the chest. `load` is how hard it is on the one who
 * carries, 0..1: a tenth of the body's own weight is nothing, half of it all there is. (Only the thing's size, mass and
 * handle say anything. `bodyMass` left out: 70 kg at 1.75 m, going with the square of the height.)
 */
Carried carryWay(const Carryable& c, double body, Opt<double> bodyMass = {});

// ---- what comes the other way (seams: nothing here acts yet) -------------------------------------

/**
 * How well a body is keeping its feet, for the day blows are answered by more than a clip: each `Contact` with a
 * `blow` adds to `push`; a little is leaned into (`Steady`), more takes a step to catch (`Stepping`), more than a step
 * can catch puts it down (`Falling`, then `Limp` on the ground, a rag doll), and it gets up from however it lies (`Rising`).
 */
struct Balance {
  enum class State : uint8_t { Steady, Stepping, Falling, Limp, Rising };
  State state = State::Steady;
  /** The speed the blows have given the weight and not yet been caught, metres a second, level. */
  Vec3 push;
  /** How far the weight is from over the feet, metres, level. */
  Vec3 off;
};
/** The room a body takes up among others: an upright capsule that goes where it is going. Two that would overlap are the pair to keep apart. */
struct Room {
  Vec3 at;
  double radius = 0, height = 0;
  /** Metres a second: with it, where the two will be nearest and how much of their paths overlaps, which is what tells a brush from a bump. */
  Vec3 going;
  double mass = 0;
};

}  // namespace fx::world
