// What the files of perform.h share: what is solid as it is seen from above, what an arm is at, and the numbers a body acts by.
#pragma once
#include "../core/math.h"
#include "../userdata.h"
#include "perform.h"
#include "solids.h"

namespace fx::world {

using anim::sided;

// ---- what is solid -------------------------------------------------------------------------------------------------

/** A solid as it stands on the floor: a box seen from above, half as wide and half as deep as `hx`, `hz`. A post is the square round it. */
struct Footprint { double x, z, hx, hz, c, s; };
/** The solid if it is in the way of something `height` tall standing at `y`: not what is overhead, not what is underfoot. */
Opt<Footprint> footprint(const Solid& o, double y, double height);
/** How far a spot is clear of a solid, as `keepOut` measures it (less than 0: inside it); INF where it is not in the way there. */
double clearOf(const Solid& o, const Vec3& p, double height);
bool within(const Footprint& b, double x, double z, double grow);
/** Does the straight way from one point to another go through a box grown by `grow`? */
bool crosses(const Footprint& b, double x0, double z0, double x1, double z1, double grow);

// ---- the numbers ---------------------------------------------------------------------------------------------------

/** How far short of a place a hand may be and still be there, metres for a body 1.75 m tall; and how much of that it may be short when it is asked, before it sets off, whether it can get there. */
inline constexpr double GAP = 0.05, SURE = 0.6;
/** Seconds the fingers take to close on a thing, and to open off one. */
inline constexpr double CLOSE = 0.16, OPEN = 0.14;
/** A turn on the spot smaller than this is a shuffle of the feet, with no clip of its own. */
inline constexpr double SHUFFLE = 14 * DEG;
/** How far below it the ground may be and still be a step down, metres for a body of 1.75 m: past that it is a fall. And what falls, falls at this. */
inline constexpr double DROP = 0.45, G = 9.81;
inline constexpr Vec3 UP{0, 1, 0};

inline double wrap(double a) { return a - TAU * round(a / TAU); }
inline double ease(double u) { return u * u * (3 - 2 * u); }
inline double clamp01(double v) { return max(0, min(1, v)); }

/** Whether `o` is `of` or inside it. */
bool inside(const Object3D* o, const Object3D* of);
/** What all it is in is in. */
const Object3D* topOf(const Object3D* o);

// ---- an arm --------------------------------------------------------------------------------------------------------

/** A thing in a hand: how the scene keeps it, where the cast last put it (in what, and where in that), how fast it goes, and how it comes out from where it was. */
struct Performer::Holding : Hold {
  /** Taken by the cast, and so told of; or found in the hand. */
  bool own = false;
  const Object3D* parent = nullptr;
  /** What all it is in is in, the scene itself: what it is in taken out of that takes it out of the scene. */
  const Object3D* top = nullptr;
  Opt<Vec3> wrote, was;
  struct Out { Vec3 from, way; double to = 0, t = 0, len = 0; Fn<void()> then; };
  Opt<Out> out;
  /** How far it is pushed out of what is solid, and how long it has been held fast. */
  Vec3 push;
  double fast = 0;

  Holding(std::shared_ptr<Object3D> it, Keep how, bool own) : Hold{.thing = std::move(it), .keep = std::move(how), .velocity = {}}, own(own), parent(thing->parent), top(topOf(thing.get())) {}
};

/** What an arm is at. */
struct Performer::Arm {
  Sight on;
  double weight = 0, ease = 0.35;
  Vec3 at;
  /** What it was sent with. */
  Of<Quat()> how;
  Opt<Vec3> pole;
  bool wrist = false;
  Opt<std::variant<P3, Str>> point;
  Fn<void()> then;
  /** A thing the hand goes to by one of its grasps, to take it or to lie on it: the grasp, and the hand on the thing as it comes round to that. */
  struct Grab { std::shared_ptr<Object3D> thing; bool take = false; std::shared_ptr<const Grip> grip; Vec3 at; Quat turn; };
  Opt<Grab> grab;
  /** What it holds, as the cast sees it; and the keep that the next thing it takes is to be held by. */
  std::shared_ptr<Holding> held;
  Keep next;
  /** How far the keep of what it holds has come in. */
  double keeping = 0;
  /** What it holds is being put down: the turn it is to have there, in the scene (left out: as it is carried), and the one it has; another way it lies, and what it is turned to. */
  struct Set { Opt<Quat> turn; Quat now; Opt<P3> up, base; Opt<FaceTo> face; };
  Opt<Set> set;
  /** How far short of where it was sent the hand came last frame, how long it has been so, and what is told if it stays so. */
  double gap = INF, shortFor = 0;
  Fn<void(Unable)> fail;
  /** The hand stays as it got there: it has closed on a thing, or let one go. */
  struct Stay { Vec3 at; Opt<Quat> turn; };
  Opt<Stay> stay;
  struct Wait { double t = 0; Fn<void()> then; };
  std::shared_ptr<Wait> wait;
  /** It has just let a thing go: the fingers as they open off it, and for how long they have. */
  struct Let { FingerTurns open; double t = 0; };
  Opt<Let> let;
  /** Where the reach last sent the grip point, and the hand's turn there if it had one. */
  Vec3 sent;
  Opt<Quat> turn;
  /** How far a thing that is carried level has come to be, and whether the arm is this one's just now. */
  double carry = 0;
  bool live = false;
  /** How far the thumb of a hand laid on its thing has come under it (`Grip::lift`). */
  double lift = 1;
  /** The fingers a hand that points has, for as long as it is out. */
  Opt<FingerTurns> fingers;
  /** Where the hand was last, sent by a point of what it holds (`ReachOptions::by`): the next frame goes on from there. */
  Vec3 by;
  /** A thing at the mouth that goes as the hand does: how far it is rolled about the way to the lips for the arm's sake, radians, and where that is going. */
  double roll = 0, rollTo = 0;
  /** Counts the times it has been sent: what was to be said of an errand it has been sent off since is not. */
  int errand = 0;
  /**
   * Sent this frame, and not yet asked whether it can get there; by how much it cannot (0: it can); and one that is
   * not asked at the outset, what it goes to being still on its way to where it can (a thing held out to it).
   */
  bool fresh = false;
  double cannot = 0;
  bool late = false;
  /**
   * Sent on to another place while it was out: how far what it goes to is still behind the place it was sent (it
   * leaves from where it was, and comes to rest there as a hand does), how fast that closes, how far it was at the
   * outset and the turn it had there; and that it has just been sent on, the place not yet known.
   */
  Vec3 lag, lagV;
  double lagFrom = 0;
  Quat lagTurn;
  bool sentOn = false;
  /** What of the trunk's lean is this hand's, this frame, back and aside, degrees; and the turn the hand had in the scene when it was last laid. */
  V2 leans{};
  Quat did;
  /** The errand `sent` is of: the place this hand was last sent is one of the errand it is on. And the errand `at` was last asked for, and the trunk's lean. */
  int sentFor = -1, foundFor = -1, leantFor = -1;
  /** The arm as the last frame laid it: the errand it was on, what was in the hand, its three bones, and where the shoulder it hangs from was in the scene. */
  int laidFor = -1;
  const Object3D* laidWith = nullptr;
  std::array<Quat, 3> laid;
  Mat4 laidOn;
  /** The side of the line from shoulder to hand the last frame's solve put the elbow on, in the scene, where there was one; and the same of the solve that holds a thing as it is kept (`keep`), which comes after it and goes on from its own. */
  Opt<Vec3> side, keptSide;

  /** Nothing left of a place it was on its way from. */
  void arrived() { lag.set(0, 0, 0), lagV.set(0, 0, 0), lagFrom = 0; }
};

}  // namespace fx::world
