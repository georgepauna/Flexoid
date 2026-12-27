#pragma once
#include "../base.h"
#include "../three/math.h"

namespace fx::animals {

class Animal;

// What the rules of a game ask of a body, so that nobody measures a species by hand: how much room it takes, how fast it goes
// and how tight it turns, and what of it can be hit.

/** A part that can be hit: all that is nearer than `r` to the line between two points, which go with a bone (metres, in the animal as it was made). */
struct AnimalShape {
  /** `head`, `neck`, `body`, `legs`, `tail` or `wing`. */
  Str name;
  int bone = 0;
  V3 from{}, to{};
  double r = 0;
};
struct AnimalBody {
  /** From its nose to the end of its tail as it stands, and from side to side, horns and all: the gap it goes through. Metres. */
  double length = 0, width = 0;
  /** How far over the joint of its first bone a bar hangs clear of it. */
  double bar = 0;
  /** Each way it has of going ahead: metres a second, and how wide a circle (its radius) it needs at that. */
  struct Going { Str clip; double speed = 0, circle = 0; };
  List<Going> gaits;
  List<AnimalShape> shapes;
};

AnimalBody animalBody(const Animal& animal, double height);

/** Where a lock-on aims: the middle of its trunk, going with the bone that has the fore part of it. */
struct AnimalAim { int bone = 0; V3 at{}; };
AnimalAim aimOf(const List<AnimalShape>& shapes, const List<Vec3>& at, double K);

}  // namespace fx::animals
