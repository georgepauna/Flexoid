/**
 * Pockets, pouches and bags as places to keep a thing. They are carry points like a scabbard's (carry.h), with
 * nothing of their own in them: `keeps` names each with `ITEM`, and `keepIn` places it while the part is built.
 */
#pragma once
#include "types.h"

namespace fx::parts {

/** What a part with these pockets `keeps`. */
inline const Named<Str> FRONT_POCKETS{{"pocketL", "item"}, {"pocketR", "item"}};
inline const Named<Str> SEAT_POCKETS{{"seatL", "item"}, {"seatR", "item"}};
inline const Named<Str> BREAST_POCKET{{"breastL", "item"}};
inline const Named<Str> BREAST_POCKETS{{"breastL", "item"}, {"breastR", "item"}};
inline const Named<Str> INSIDE_POCKETS{{"insideL", "item"}, {"insideR", "item"}};

/** A place on a surface and the way out of it there. Anything with a `p` and an `n` will do. */
struct Mouth {
  Vec3 p, n;
  Mouth(const Vec3& p, const Vec3& n) : p(p), n(n) {}
  template <class T> requires(!std::is_same_v<T, Mouth> && requires(const T& t) { Vec3(t.p); Vec3(t.n); }) Mouth(const T& at) : p(at.p), n(at.n) {}
};

struct Where {
  Opt<double> deep = {};
  Opt<double> tilt = {};
  Opt<Vec3> down = {};
  Opt<Side> hand = {};
  bool open = false;
  double over = 0;
  /** How far the way in leans to the middle of the body and to the front, as a share of the way down. */
  Opt<V2> lean = {};
  /** The hand is the one of the other side: a breast pocket, the inside of a coat. */
  bool across = false;
  /** Whose side the place is, where it is on the middle of the body and its x says nothing: a pouch worn in front. */
  Opt<Side> side = {};
};

/**
 * A pocket as a place to keep a thing. `mouth` is the middle of its opening, `n` the way out of the surface there; a
 * hand goes in along `down`, fingers first, leaning into the body by `tilt` degrees so that it passes under the
 * cloth at the mouth and its wrist stays outside. The point is where the hand has the thing, the middle of its palm
 * `deep` past the mouth, turned for the hand of `hand` to lie there palm to the body; the way out is back along the
 * hand's own length until the fingertips are clear of the mouth. By default the hand is the one on the side the
 * place is named for (`pocketR`: the right); a breast pocket is for the other one. `open`: the palm faces away from
 * the body instead, for a pocket on the inside of a coat.
 *
 * `over` (0..1) is for a mouth a hand cannot go into flat, a small pouch on a belly or a pocket on the breast: the
 * hand lies over it instead, along `down` as its arm brings it and turned palm to the ground, a finger's breadth
 * above the mouth; its fingers hook in (the solver curls them where the way out is not the hand's
 * own length) and what it takes comes up and away from the body.
 */
void keepIn(Ctx& c, const Str& id, Bone bone, const Mouth& mouth, const Where& o = {});

/** The name of a place on each side; empty where there is none. */
struct BothSides { Str L, R; };
/**
 * The same for whichever side of the body the mouth is on: `ids` names the place for each. Nothing is placed where
 * the part does not keep that place, or has placed it already (the first pouch on a side is the one a hand goes to).
 */
void keepAt(Ctx& c, const BothSides& ids, Bone bone, const Mouth& mouth, const Where& o = {});

/** At a place on a tube (`t` along it, `theta` round it), `off` above its surface. */
void keepOn(Ctx& c, const BothSides& ids, Bone bone, const Tube& tube, double t, double theta, double off, const Where& o = {});

/**
 * A breast pocket: `t` is its top and `theta` its middle. The other hand comes over it as its arm brings it, up
 * across the chest, and hooks its fingers into the mouth; what it takes comes up and forward.
 */
void breastPocket(Ctx& c, double t, double theta, double off);

/** The pocket inside a coat front: the other hand goes in flat under the front edge at `theta`, across the chest at `t`. */
void insidePocket(Ctx& c, double t, double theta, double off);

/**
 * A pouch or a bag on the belt, open at the top: `at` is where it sits on the body, `h` its height and `d` how far it
 * stands out. A hand goes down the middle of one that takes it (`deep` above 0). A small one takes the fingers only,
 * and at the side of the hip they go in from above as into a pocket; on the front of the body, where the forearm
 * comes across a belly, the hand lies over the mouth and hooks them in (`keepIn`'s `over`).
 */
void beltPouch(Ctx& c, const Mouth& at, double h, double d, const Where& o = {});

struct Across { Vec3 down; double over; };
/**
 * How the arm of its side brings a hand to a mouth at `p` on the belt: the way its fingers point (`down`), from
 * where the elbow is with the hand at the waist and along the body, and `over`, how far it lies across the
 * mouth and not down in it: 1 on the front of the body, 0 from the side of the hip back, where the arm hangs over it.
 */
Across acrossTo(Ctx& c, const Vec3& p, const Vec3& n, Opt<Side> side = {});

}  // namespace fx::parts
