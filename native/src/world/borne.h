#pragma once
#include "touch.h"

namespace fx::world {

/**
 * Somebody carried by somebody else: on a lap, on an arm, in both arms, over a shoulder, by two, or going on another's shoulder.
 * The clips have how each of them holds themselves (`anim/borne.h`); here the one who is carried is put where the other's body
 * has room for them, whatever the size of either, and the hands of both are laid on each other.
 */
struct Way {
  struct Laid { Hand hand; BodySpot spot; };
  struct Lies { BodySpot mine, theirs; };
  /** The clip of the one who is carried, and what whoever carries them plays: a clip of the whole body, or a gesture over their steps. */
  Str clip, by;
  /** How far the one who is carried is turned to the bearer's left, degrees. */
  double yaw = 0;
  /** What of the one carried lies on what of the bearer: its places averaged, by height and across. */
  List<Lies> on = {};
  /** And what of them comes up against what of the bearer: the one of `theirs` that is furthest out to where they are, `gap` metres (of the smaller one) between. */
  List<BodySpot> mine = {}, theirs = {};
  /** Which way that is from the bearer, to the left and ahead. */
  V2 out{0, 1};
  double gap = 0;
  /** The hands of the one who is carried on the bearer, the bearer's on them, and those of a second bearer. */
  List<Laid> holds = {}, held = {}, also = {};
};
/** The ways to be carried, those of one side for the usual one: a lap's right thigh, the left arm, the right shoulder. */
const Named<Way>& BORNE_WAYS();

class Borne {
 public:
  /** Where the one who is carried is, as long as they are, and turned how far (degrees to the left of +Z). */
  Vec3 at;
  double yaw = 0;
  explicit Borne(Flexoid& who) : who(who), mine(who) {}
  /** Be carried from now on, `weight` 0 to 1 so much of the way from where one stands; `also`: the second of two bearers ("two"), who goes ahead. */
  Borne& on(Flexoid& by, const Str& how, double weight = 1, Flexoid* also = nullptr);
  Borne& off();
  /** Whether a bearer is there. */
  explicit operator bool() const { return way != nullptr; }
  /** A bearer is no more: nothing is asked of them again. */
  void gone(const Flexoid* f);
  /** How far each hand was from its place in the last `update`, metres: the one's that is carried, left and right, and the bearer's. */
  std::array<double, 4> shortBy() const;
  /** Puts the one who is carried where they are, and lays the hands. Every frame, once all of them have been updated and the bearers are where they stand. */
  void update();

 private:
  Flexoid& who;
  Toucher mine;
  struct Bearer { Flexoid* who; std::unique_ptr<Toucher> hands; };
  Opt<Bearer> theirs, second;
  const Way* way = nullptr;
  double weight = 1;
};

}  // namespace fx::world
