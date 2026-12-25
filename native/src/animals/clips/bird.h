#pragma once
#include "../birds.h"
#include "index.h"

/**
 * What every bird can do. A species has all of these in its own proportions and its own ways (`BirdWays` in birds.h,
 * `Manner`, `gaits`), and puts its own in place of those it does another way. The words for a bird that `APose` has
 * not: `wings`, `fan` (the tail), `toes`, `over` (its weight over a foot), `darts` (a head that moves in jerks), `flight`,
 * `brood`; and from birds.h `neckTo` and `beakTo`. A species' own clips go through `alive()`, so that what hangs on its
 * head shakes in them too. A species says `bring_animals_clips_bird()` and `using namespace bird_clips;`.
 */
namespace fx { void bring_animals_clips_bird(); }
namespace fx::animals::bird_clips {

struct Wings {
  /** How far the arm and the feathers are opened: 0 folded, 1 stretched. */
  double spread = 0;
  /** How far the wing is lifted off the side, degrees: 0 as it lies there, 90 straight out, 170 up over the back. */
  double raise = 0;
  /** The whole wing ahead (over 0) or back, degrees. */
  double sweep = 0;
  /** The hand folded again on a wing that is spread (0 to 1), as on the way up. */
  double fold = 0;
  /** The end of the wing bent up (over 0) or down against its root, degrees. */
  double bend = 0;
  /** Its leading edge down, degrees. */
  double pitch = 0;
};
/** Both wings, or one `side` ('L', 'R'). Said once a frame for a wing: it is the whole pose of it. */
APose& wings(APose& p, const Wings& o, char side = 0);
inline APose& wings(APose& p, const ClipContext&, const Wings& o, char side = 0) { return wings(p, o, side); }
/** The tail's fan opened by so many degrees on each side, its roof laid flat (`flat` 0 to 1) as it opens. Over the tail's own `p.tail`. */
APose& fan(APose& p, double open, double flat = 1);
struct Grip { double grip = 0, shut = 0; };
/** The toes: closed about what it stands on (`grip`, degrees at each joint; under 0 lifted), folded together (`shut` 0 to 1). */
APose& toes(APose& p, const Grip& o, char side = 0);
/** After `stride`: the toes close as a foot is lifted and open before it comes down. */
APose& tread(APose& p);
/** A leg off the ground ("L", "R", "*") set by where its bones point, `k` of the way: degrees from straight down (90 ahead, -90 back) of thigh, shin, foot and toes, however the trunk is tipped (say that, `p.up`, first). */
APose& dangling(APose& p, std::string_view id, double k, const V4& to, double splay = 0);
/** Its weight over one foot (1 its left, -1 its right): all of it at 1, so that the other can be lifted. */
APose& over(APose& p, const ClipContext& a, double side);
/** A value that moves in jerks and holds still in between: at each time quickly (within `quick` seconds) to the next. How a bird moves its head. */
double darts(double t, const V2* k, int n, double quick);
inline double darts(double t, std::initializer_list<V2> k, double quick = 0.1) { return darts(t, k.begin(), static_cast<int>(k.size()), quick); }
inline double darts(double t, const List<V2>& k, double quick = 0.1) { return darts(t, k.data(), static_cast<int>(k.size()), quick); }
/** As it stands about: the neck, the head, the tail and the wings as this one has them. */
void carried(APose& p, const ClipContext& a, double run = 0);
/** The neck stretched out from the breast: `up` degrees over level, `much` how much of its length (0.92), the head kept level or looking `look`. */
void reach(APose& p, const ClipContext& a, double up, double much, double k = 1, const birds::Gaze& look = {});
/** One beat of the wings at `u` (0 to 1): down slowly and spread, up quickly with the hand folded, the tips always late. Lifted `mid` degrees in its middle (90 is level). */
Wings beat(double u, const birds::BirdWays::Beat& o, double much = 1, double mid = 90);
struct Flight { double up = 0, bank = 0; Opt<double> fan; double legs = 1; };
/** In the air, `k` of the way there from standing: the trunk level, the legs up or behind, the neck out, the tail open. The wings are said apart. `up` tips it, `bank` leans it over to its left. */
void flight(APose& p, const ClipContext& a, double k, const Flight& o = {});
/** Down on its feet with its breast on the ground, `k` of the way, the neck drawn in: brooding. */
void brood(APose& p, const ClipContext& a, double k, double neck = 1);
/** The head laid back and put under the feathers of its left wing, `k` of the way. */
void tuck(APose& p, const ClipContext& a, double k);
/** The feathers shaken into place after the wings are shut: a shrug of the wings and a wag of the tail, dying out from `t` = 0 on. */
Wings settle(APose& p, double t);

/** Clips in which the bones a species has said are loose (`dangle` in birds.h) swing on after the head. Every clip of the plan is; a species puts its own through it. */
OwnClips alive(const OwnClips& clips);
/** One by itself. */
AnimalClip alive(const AnimalClip& clip);

/** Dead on its side, `k` of the way over (to its right). */
void felled(APose& p, const ClipContext& a, double k);

const Clips& BIRD();

}  // namespace fx::animals::bird_clips
