#pragma once
#include "../base.h"
#include "../core/math.h"
#include "gait.h"

namespace fx::anim {

/** When the hand of `ShoulderSack` has the neck of the sack, and when that of `SetDownSack` lets it go: seconds into the clip. */
inline constexpr struct { double take = 0.5, leave = 1.22; } SACK_TIMES;
/** Where the sack of those two stands: its grip point (the neck, where the fist has it) from the figure's place, its bulk ahead of that and its foot on the floor. */
const ClipPlace& SACK_STANDS();
/**
 * The basket of `CarryCrook` on the forearm it hangs from: the hoop over the arm a hand's breadth before the elbow, the
 * arm through it (the basket's own x along the forearm), let hang from there.
 */
const ClipInfo::Borne& BASKET_BORNE();
/** The crate of `Carry` on the chest: its foot, between the palms. */
const ClipInfo::Borne& CRATE_BORNE();
/** The tied sack of `CarryArms` on the chest: its foot before the belt and its top leant back to the breast. */
const ClipInfo::Borne& SACK_BORNE();
/**
 * The tied sack two contest (`TugSack`): where it stands, by its cord, its broad faces to the front and the back; and
 * where the fist has it, in the cloth of its shoulder on that arm's side. Whoever faces the other way with the same
 * sack before them has its other shoulder.
 */
const ClipPlace& SACK_TUGGED();
const ClipPlace& SACK_SHOULDER();

V3 unit(const V3& v);
/**
 * A place in the character's space (x to its left) as a reach takes it (x to the arm's own side). With `size`
 * (`Pose.size`) the place is in metres whatever the size of the body.
 */
V3 at(Hand side, const V3& v, double size = 1);

/**
 * How far ahead of the cook's place the middle of the pot of `Stir` is: as the clip was drawn, the nearest and the
 * furthest an arm has it at (`Workplace.ahead`), and how far ahead of that place the edge of an open fire has to be
 * for the toes to be out of it (`Workplace.fire`).
 */
inline constexpr struct { double drawn = 0.42, near = 0.34, far = 0.6, feet = 0.34; } POT_AHEAD;
/**
 * The pot of `Stir` as a character was told it is (`Flexoid.workAt`), or as the library's stands on its stove: the top
 * it stands on, its rim, half its width there, and how far ahead its middle is (`z`). Told an open fire it stands over
 * (`Workplace.fire`): `fire` is how far ahead the middle of that fire is, the cook's toes at its edge, and the pot is
 * as near to that middle as an arm has it.
 */
struct PotAt { double top, rim, r; bool handle; double z; Opt<double> fire; };
PotAt potAt(const Workplace& w = {});
/**
 * The cup `PourOut` pours into, which is not in the pourer's hands: what its foot is on (a table that was told,
 * `Workplace.height`, or the hand of whoever holds it out: 0.975 m as drawn), and its mouth, 10.2 cm over that.
 * `CUP` is where it is before the pourer, how far its mouth and its foot are from its grip point (the library's cup),
 * and how far off whoever holds one out stands, turned to the pourer (`apart`).
 */
inline constexpr struct { double x = -0.04, z = 0.45, mouth = 0.057, foot = 0.045, held = 0.975, apart = 0.78; } CUP;
struct CupAt { double foot, mouth; };
CupAt cupAt(const Workplace& w = {});
/**
 * Where `OfferCup` holds its cup out, by the cup's grip point: across from a pourer `CUP.apart` away, under the spout
 * of `PourOut` told the same height (`Workplace.height`: where the foot of the cup is, 0.975 m as drawn).
 */
V3 cupOffered(const Workplace& w = {});
/**
 * The pail of `SetDownPail` and `TakeUpPail`: where it stands, beside the right foot and a little ahead of it, clear of
 * the knee that bends; how far its foot hangs under the fist that has its bail (the library's pail); and when the hand
 * of the one takes the bail and that of the other lets it go, seconds into the clip.
 */
inline constexpr struct { double x = -0.37, z = 0.1, drop = 0.41, take = 0.8, leave = 1.15; } PAIL;
/** What that pail stands on (`Workplace.height`: the floor as drawn; a bench, a cart's bed or a well's rim up to 0.9 m), and where the fist has its bail then. */
struct PailAt { double foot; V3 fist; };
PailAt pailAt(const Workplace& w = {});
/** The table of `Slice` and `Wipe`: how far its top is from the 0.90 m they were drawn at. */
double tableAt(const Workplace& w = {});
/** The desk of `Write`: its top in the lengths of a seat, which is as big as who sits on it (`size`: the rig's `K`), 0.74 as it was drawn. */
double deskAt(const Workplace& w = {}, double size = 1);
/** The work of `Hammer`: how high its top is as the clip was drawn, in the figure's own lengths (an anvil at mid-thigh: 0.74 m for the usual body), and how much higher it is where the character was told (`Workplace.height`, metres). */
inline constexpr struct {
  double top = 0.77;
  double dy(const Workplace& w = {}, double size = 1) const { return w.height ? clamp(*w.height / size, 0.62, 1.12) - 0.77 : 0; }
} HAMMER;
/** What `ChopLog` cuts: how far ahead of the figure's place the edge of the library's axe comes down, how high over the ground it stops as drawn, and where on the axe that edge is from the fist (out along the haft, and ahead of it). */
inline constexpr struct { double z = 0.8, stop = 0.4, out = 0.6, edge = 0.138; } LOG;
/** How high over the ground that edge stops: `Workplace.height`, metres. */
double logAt(const Workplace& w = {});

/**
 * What the work of a house is done at, for a figure that was told (`Flexoid.workAt`) and one that was not (`{}`): in metres
 * from the figure's place (to its left, up, ahead). By the clip: `WORKPLACES().at("Stir")({})`.
 */
const Named<Fn<List<ClipPlace>(const Workplace& w)>>& WORKPLACES();

const Named<ClipDef>& CHORES();

}  // namespace fx::anim
