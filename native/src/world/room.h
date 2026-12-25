#pragma once
#include "contact.h"

namespace fx::world {

/**
 * How two bodies meet. `clear`: they pass with room to spare. `brush`: their shoulders would just touch; neither slows,
 * each turns a shoulder and leans away. `slide`: a good part of each is in the other's way; they are pushed aside, the
 * lighter more, and slip past a little slower. `bump`: all but head on; they stop, and at speed it is a blow.
 */
enum class Meeting : uint8_t { clear, brush, slide, bump };

struct Passing {
  Meeting kind = Meeting::clear;
  /** Seconds until they are nearest (0: now, or they are parting). */
  double t = 0;
  /** How far apart their middles are then, metres, and how much of the room the two need side by side is missing: 0 none, 1 dead centre. */
  double miss = 0, overlap = 0;
  /** How fast they are coming together, metres a second. */
  double closing = 0;
  /** From the first to the second as they are now, level and of unit length. */
  Vec3 normal;
  /** The same where they will be nearest: the side of the first that the second passes on. Dead centre, its right. */
  Vec3 side;
  /** They are within a hand's breadth of each other now. */
  bool touching = false;
};

/** Under this much of the room missing it is a brush, under the second a slide, past that a bump. */
inline constexpr struct { double brush = 0.25, bump = 0.7; } MEETS;

/** How two bodies will meet in the next `ahead` seconds, if each goes on as it is going. */
Passing meeting(const Room& a, const Room& b, double ahead = 0.6);

class Met;
/** What happened between two, told once a meeting. `normal` points from the one told to the other. */
struct MeetEvent {
  /** (never `clear`) */
  Meeting kind = Meeting::brush;
  Met* with = nullptr;
  double speed = 0;
  Vec3 at, normal;
  /** The same as a touch on the body, for whatever answers blows: a shoulder for a brush or a slide, the chest for a bump, with what hit it and how hard. */
  Contact contact;
};

/** One body among the others, and what the frame makes of it. The game sets `room` (and `yaw`) before `Rooms::update` and reads the rest after. */
class Met {
 public:
  /** The game's own, which stays where it is for as long as this is among the others. */
  Room& room;
  /** Whose it is, for the game (null: nobody said). */
  void* who;
  /** Metres to move the body by this frame, level: so that no two overlap, and to slip past. */
  Vec3 push;
  /** A speed given to it by a bump, metres a second: for the game to let die away. Set in the frame of the bump only. */
  Vec3 shove;
  /** How much of its own speed it keeps, 0..1: a slide slows it, a bump stops it. Eased. */
  double slow = 1;
  /** Radians to turn the whole body by this frame, + to its left: two that meet off centre roll round each other. */
  double pivot = 0;
  /** What shows of it, eased in and out, degrees: the chest turned (+ to the left) and leant (+ to the left). */
  double turn = 0, lean = 0;
  /** What it met this frame, each meeting once. */
  List<MeetEvent> events;
  /** Which way it faces, radians about the vertical, 0 along +z. Without it the way it is going. */
  Opt<double> yaw;
  /** Stands its ground: it is pushed like one several times its weight (feet planted, not walking). */
  bool planted = false;
  /** Takes no part for now: it lies on the ground, and is stepped over. */
  bool away = false;

  explicit Met(Room& room, void* who = nullptr) : room(room), who(who) {}

 private:
  friend class Rooms;
  /** Which one it is of all that ever were. */
  int id = 0;
  /** What it should show, before easing. */
  struct { double turn = 0, lean = 0, slow = 1; } want;
};

/**
 * Bodies kept out of each other. Each frame, after every body's `room` is where it stands and how it means to go:
 * `update(dt)`, then for each `Met` move its root by `push`, turn it by `pivot`, scale its speed by `slow`, add `shove`
 * to whatever the game lets die away, show `turn` and `lean` on the chest (`turnChest`) and answer its `events`.
 */
class Rooms {
 public:
  List<std::shared_ptr<Met>> all;
  /** How far ahead a meeting is seen, seconds. */
  double ahead = 0.6;

  std::shared_ptr<Met> add(Room& room, void* who = nullptr);
  void remove(const Met* m);
  void update(double dt);

 private:
  struct Pair { Meeting kind = Meeting::clear; bool told = false; double apart = 0; };
  std::map<std::pair<int, int>, Pair> pairs;
  int next = 0;
};

/**
 * The way to go for one who sees the others coming: `want` (metres a second, level) bent round whoever is in the way
 * within `ahead` seconds, to the side there is more room on, and held back just before them if there is no getting
 * round. `care` 0..1 is how much room it leaves: at 1 it passes clear, at a half it brushes, at a third it slides past, at 0 it has not
 * looked.
 */
Vec3 steer(const Room& me, const List<const Room*>& others, const Vec3& want, double care = 1, double ahead = 1.6);

}  // namespace fx::world
