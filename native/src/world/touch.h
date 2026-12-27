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
  /** How much the fingers of a hand laid there keep from going along the tube, 0 to 1. Left out: 0.85 on a limb, which a hand goes round, and 0 elsewhere. */
  Opt<double> across = {};
};
/** The spots that have a name, those of a limb for the left one: `spotOf`. */
const Named<BodySpot>& BODY_SPOTS();

/** The same spot on the other side of the body. */
BodySpot mirrorSpot(const BodySpot& spot, const Rig& rig);
/** A spot by its name, on the left or on the right (of the chest, the belly, the back and the head as well: a little to it). */
BodySpot spotOf(const Str& name, Hand side, const Rig& rig);
/** Where a spot of somebody's body is in the scene, as they are this moment (their matrices up to date); `off`: the way straight off the skin there, which a hand has not. */
Vec3 bodySpot(const Flexoid& f, const BodySpot& spot, Vec3* off = nullptr);

/** A hand of one clip on the body of whoever is in the other clip. */
struct Touch {
  Hand hand = Hand::L;
  BodySpot spot;
  /** From when it is there to when it leaves, in seconds of the clip; the whole of it where that is not said. */
  Opt<double> from = {}, to = {};
  /** Where that spot is when both are 1.75 m tall, in metres from the place of the one whose hand it is: the hand then goes on doing there what the clip has it do (wiping, pressing). Left out: it stays right on the spot. */
  Opt<Vec3> was = {};
  /** Not on the spot but so far from it, metres to the left of the one whose hand it is, up and ahead: the other end of what two hands have between them. */
  Opt<Vec3> by = {};
  /** Hand in hand, both halfway to each other and palm to palm, the fingers closed so far (0 to 1). */
  Opt<double> clasp = {};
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
  /** Keeps a hand on a spot of the other's body, whatever the clip has it do; `weight` is how much of the way it goes, which is how it is eased in and out. `of`: on the body of somebody else. `meet`: how far a hand that is held comes to meet this one where the arm is too short, metres (0: it lies still, and the trunk goes there). `palm`: the hand is turned to lie on the skin with its palm, its fingers round what is there, and a hand that is held is turned to it as well; without it the hand stays as its clip has it. */
  Toucher& hold(Hand hand, const BodySpot& spot, double weight = 1, Flexoid* of = nullptr, double meet = 0.35, bool palm = true) {
    if (!of) of = other;
    const auto& last = held[hand];
    if (of) held[hand] = Held{spot, weight, of, meet, palm, last && last->of == of && last->spot.on == spot.on ? last->over : true};
    return *this;
  }
  /** Lets go: at the next `update` the hand is the clip's again. */
  Toucher& letGo(Hand hand) { return held[hand] = {}, *this; }
  /** Somebody whose hands these were on is no more: lets go, and leaves that one's alone. */
  void gone(const Flexoid* f);
  /** Whether anything here still goes by somebody: whom these are with or on, or whose hand came to meet one. */
  bool minds(const Flexoid* f) const;
  /** Sends the hands. Every frame, after both figures' `update` and once both are where they stand. */
  void update();
  /** Gives both hands back to the clip. */
  void release();
  /** Gives the arms and the trunk back to the clips until the next `update`, for whoever wants to know how the figure is by itself. */
  void clear();

 private:
  struct Held { BodySpot spot; double weight = 1; Flexoid* of = nullptr; double meet = 0; bool palm = true, over = true; };
  struct Met { Flexoid* of; Hand hand; };
  /** Where a hand goes and how much of the way; with `turn` it is turned `as` that and its fingers closed by `curl`, and with `theirs` the hand it takes is turned as `other` and brought to `stays`, by as much as this one is (and `meet` further at most), if this one gets there. */
  struct To { Vec3 at; double weight = 0; bool turn = false; Quat as; bool theirs = false; Quat other; Vec3 stays; double meet = 0; double curl = 0; };
  struct Now { const Touch* touch = nullptr; double weight = 0; };
  Flexoid& who;
  PerHand<Opt<Held>> held;
  /** What each hand is on in this `update`: that, or a hand it clasps in its clip. */
  PerHand<Opt<Held>> now;
  /** The hands that came to meet these. */
  PerHand<Opt<Met>> met;
  /** The hands whose fingers are shaped, these and those that came to meet them. */
  List<Met> shaped;
  PerHand<bool> on{false, false};
  PerHand<To> to;
  bool leant = false;
  /** The clips' own touches at this moment, with how much of each there is. */
  List<Now> touches() const;
  /** Where a hand goes that is laid down with its palm, and how it is turned there; what it says of the hand it is on is kept in `on`. */
  void lay(Hand hand, Held& on, const Opt<double>& clasp = {});
  /** Shapes the fingers of the hands that lie on something, and gives those back that no longer do. */
  void fingers();
  /** The hand of the other's that this one is on, if it is on one. */
  Opt<Hand> meets(Hand hand) const;
  /** The hands that came to meet these are their own clips' again. */
  void part();
};

}  // namespace fx::world
