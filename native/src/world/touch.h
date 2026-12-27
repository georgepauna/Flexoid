#pragma once
#include "../Flexoid.h"
#include "../core/rig.h"

namespace fx::world {

using anim::PerHand;

/**
 * A spot on somebody's body: on the skin of one of its tubes, or in the middle of one of its closed hands. It is the same spot on every body,
 * a wide one or a thin one, and goes along with it however it stands or lies.
 */
struct BodySpot {
  /** The name of a tube, or `gripL`, `gripR`. */
  Str on;
  /** How far along the tube, 0 to 1 (the torso upwards, the limbs outwards), and how far round it, in degrees from the tube's own `u`. */
  double t = 0.5, round = 0;
  /** How far off the skin, metres of a body of 1.75 m: as thick as what lies there, a hand or cloth. */
  double off = 0;
};
/** The spots that have a name, those of a limb for the left one: `spotOf`. */
const Named<BodySpot>& BODY_SPOTS();

/** The same spot on the other side of the body. */
BodySpot mirrorSpot(const BodySpot& spot, const Rig& rig);
/** A spot by its name, on the left or on the right (of the chest, the belly, the back and the head as well: a little to it). */
BodySpot spotOf(const Str& name, Hand side, const Rig& rig);
/** Where a spot of somebody's body is in the scene, as they are this moment (their matrices up to date). */
Vec3 bodySpot(const Flexoid& f, const BodySpot& spot);

/** A hand of one clip on the body of whoever is in the other clip. */
struct Touch {
  Hand hand = Hand::L;
  BodySpot spot;
  /** From when it is there to when it leaves, in seconds of the clip; the whole of it where that is not said. */
  Opt<double> from, to;
  /** Where that spot is when both are 1.75 m tall, in metres from the place of the one whose hand it is: the hand then goes on doing there what the clip has it do (wiping, pressing). Left out: it stays right on the spot. */
  Opt<Vec3> was;
  /** How long it takes to come and to go. */
  double ease = 0.25;
};
/** Whose hand is where in the clips for two: by the clip, and by the one that the other is in. Of a hand in a hand only one goes to the other (`npx tsx scripts/dev/touch.ts` measures them). */
const Named<Named<List<Touch>>>& TOUCHES();

/**
 * The hands of one figure on another. In a clip for two they go where the other's body really is, however tall and broad either is
 * (`TOUCHES`); and any hand can be sent to any spot of the other's (`hold`), or of a third one's, and let go again. A hand on a
 * hand that does not get there is met by it.
 *
 *     Toucher t(helper, &fallen);
 *     // each frame, once both have been updated and put in their places; of two that touch each other the one who is led goes first
 *     fallen.update(dt), helper.update(dt), t.update();
 */
class Toucher {
 public:
  /** How much of the way the hands go for the clips' own touches, 0 to 1. */
  double weight = 1;
  /** How the trunk leans already, for whoever leans it as well (`leanTrunk`: degrees back, and to its left): what an arm needs comes on top of it. */
  double back = 0, aside = 0;
  /** How far each hand still was from its spot in the last `update`, metres; 0 for one that goes to none. */
  PerHand<double> shortBy{0, 0};

  /** Whose body the clips' own touches are on. */
  Flexoid* other;
  explicit Toucher(Flexoid& who, Flexoid* other = nullptr) : other(other), who(who) {}
  /** Keeps a hand on a spot of the other's body, whatever the clip has it do; `weight` is how much of the way it goes, which is how it is eased in and out. `of`: on the body of somebody else. `meet`: how far a hand that is held comes to meet this one where the arm is too short, metres (0: it lies still, and the trunk goes there). */
  Toucher& hold(Hand hand, const BodySpot& spot, double weight = 1, Flexoid* of = nullptr, double meet = 0.35) {
    if (of || other) held[hand] = Held{spot, weight, of ? of : other, meet};
    return *this;
  }
  /** Lets go: at the next `update` the hand is the clip's again. */
  Toucher& letGo(Hand hand) { return held[hand] = {}, *this; }
  /** The one a hand was on is no more: lets go, and leaves that one's hand alone. */
  void gone(Hand hand) { held[hand] = {}, met[hand] = {}; }
  /** Sends the hands. Every frame, after both figures' `update` and once both are where they stand. */
  void update();
  /** Gives both hands back to the clip. */
  void release();

 private:
  struct Held { BodySpot spot; double weight = 1; Flexoid* of = nullptr; double meet = 0; };
  struct Met { Flexoid* of; Hand hand; };
  struct To { Vec3 at; double weight = 0; };
  struct Now { const Touch* touch = nullptr; double weight = 0; };
  Flexoid& who;
  PerHand<Opt<Held>> held;
  /** The hands that came to meet these. */
  PerHand<Opt<Met>> met;
  PerHand<bool> on{false, false};
  PerHand<To> to;
  bool leant = false;
  /** The clips' own touches at this moment, with how much of each there is. */
  List<Now> touches() const;
  /** The hand of the other's that this one is on, if it is on one. */
  Opt<Hand> meets(Hand hand) const;
  /** The hands that came to meet these are their own clips' again. */
  void part();
};

}  // namespace fx::world
