#pragma once
#include "flesh.h"
#include "kit.h"
#include "pose.h"
#include "skel.h"
#include "types.h"

/**
 * What seals and turtles have in common: they are at home on land and in the water, on limbs that are paddles.
 *
 * **Limbs.** `limb` makes the bones of a pair: a bone the limb hangs by (`Fin` before, `Stern` behind), then the upper
 * and the lower arm down to the wrist, which the solver keeps on the ground, then the blade (`Palm`, `Tips`; `Sole`,
 * `Toes`). In a clip the feet stay where they stand, as with any animal; `aim` takes a limb off the ground and points
 * its arm and its blade any way that is wanted, said in the space of the trunk it hangs on.
 *
 * **The line of the body.** `line(p, {.body, .chest, .neck, .head, .loin, …}, k)` says how steeply every piece of the back
 * goes, so one clip fits a seal that lies and a sea lion that stands: both are straight in the water and both are a
 * banana in the sun. `gaze` points the head whatever is under it does.
 *
 * A pair of limbs is named "F" or "H", a side "L" or "R", and "" is both alike. What is known of the limbs is kept by the
 * skeleton, so a species gives its `Skel` back by moving it (a copy has none of it).
 */
namespace fx::animals::flippers {

inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** Clips of an animal's plan it has no use for. */
OwnClips none(const List<Str>& names);

// ---- limbs ---------------------------------------------------------------------------------------------------------------------------------------
/** Fin UpperArm Forearm Hand Palm Tips */
const List<Str>& FORE();
/** Stern Thigh Shin Foot Sole Toes */
const List<Str>& HIND();
/** Elbow (of "F"), Knee (of "H") */
const Str& CROOK(std::string_view which);
struct LimbJoints {
  V3 root{};
  V3 elbow{};
  /** What stands on the ground: the heel of the hand. */
  V3 wrist{};
  /** Where the blade begins (just past the wrist), where it bends, and its end. */
  V3 palm{};
  V3 tips{};
  V3 end{};
  /** The way out of the blade's upper side as it lies (up). */
  Pt top;
  /** A bone more in its elbow (`Elbow`, `Knee`), so that `fold` can shut the limb any way there is room for it. */
  bool crook = false;
};
/** A pair of limbs on a bone of the trunk. `stands` false: nothing of it is put on the ground by the solver, it only trails. */
void limb(Skel& s, std::string_view which, const Str& parent, const LimbJoints& j, bool stands = true);
struct Aim {
  /** Which way the arm goes from its shoulder, on the left side: [1, 0, 0] out, [0, 0, -1] back along the body. */
  Pt arm;
  /** Which way the blade goes from the wrist (the arm's), and what its upper side is turned to. */
  Pt blade;
  Pt face;
  /** The end of the blade bent to its upper side, degrees. */
  double curl = 0;
  /** The elbow folded, degrees about the animal's own X. */
  double elbow = 0;
  /** The directions are said for a trunk that lies level, not for one as it is modelled: for what swims or lies. */
  bool flat = false;
};
/** A limb taken off the ground, `k` of the way, and pointed: one side ("L", "R") or both alike (""). */
void aim(APose& p, std::string_view which, std::string_view side, const Aim& o, double k = 1);
struct Fold { V3 upper{}; V3 lower{}; Pt blade; Pt face; };
/**
 * A limb with a `crook` taken off the ground and shut like a pocket knife, `k` of the way: which way its upper arm, its
 * lower arm and its blade go (on the left side, in the space of the trunk as it is modelled), and what the blade's upper side is turned to.
 */
void fold(APose& p, std::string_view which, std::string_view side, const Fold& o, double k = 1);
/** The end of a blade bent to its upper side. */
void curl(APose& p, std::string_view which, std::string_view side, double deg);

// ---- the line of the body --------------------------------------------------------------------------------------------------------------------------
/** `number | number[]`, or nothing: one for all of the neck, or from its root on. */
struct Slope {
  List<double> at;
  Slope() = default;
  Slope(double all) : at{all} {}
  Slope(int all) : at{double(all)} {}
  Slope(std::initializer_list<double> l) : at(l) {}
  explicit operator bool() const { return !at.empty(); }
};
struct Line {
  /** Degrees each piece goes up on its way ahead: the trunk about its root, the breast, the neck (one for all of it, or from its root on). */
  Opt<double> body;
  Opt<double> chest;
  Slope neck;
  /** The head: 0 looks level. */
  Opt<double> head;
  /** Degrees each piece goes up on its way back: from the loin to the end. */
  Opt<double> loin;
  Opt<double> rump;
  Opt<double> hips;
};
struct Rest { double body = 0; List<double> front, back; };
/** How steeply the pieces of the back go as the animal is modelled. */
const Rest& restLine(const Skel& s);
/** The back laid along a line, `k` of the way from how it is modelled. What is not said goes on as what is before it. Twice adds up. */
void line(APose& p, const Line& o, double k = 1);
/** Rolled about the line it lies along, not about the one it is modelled on: what stands steep would go round like a top. Say it after `line`; left side up. */
void over(APose& p, double deg);
/** So many degrees up ahead for each piece of the trunk, over how it lies: `at` 0 the tail, 1 the breast. A wave that runs along it is `[=](double at) { return 10 * wave(u - 0.5 * at); }`. */
void ripple(APose& p, const Fn<double(double at)>& fn);
/** How a bone lies in the animal's space, by the pose alone (not the legs' own bones, which the solver sets). */
Quat turned(const APose& p, std::string_view bone);
/** Where a bone's joint is, by the pose alone, from where the root is (the animal's own units). */
Vec3 placed(const APose& p, std::string_view bone);
/** The head brought to look so many degrees up, to its left and tilted, whatever is under it does; `k` of it. Say it last. */
void gaze(APose& p, const Turn& o, double k = 1);
/** How much longer the animal's own units are than its legs: `p.y += 0.1 * unit(a)` moves it a tenth of its length. */
inline double unit(const ClipContext& a) { return 1 / a.L; }
struct Put { double out = 0, up = 0, ahead = 0, toe = 0, tip = 0; };
/** A limb that stands set down somewhere else: so far out, up and ahead of where it is modelled (the animal's own units), `toe` turned out, `tip` on its fingers. */
void put(APose& p, const ClipContext& a, std::string_view id, const Put& o, double k = 1);
/** Breath that is seen on a fat animal: the back rises and the head with it. */
void breath(APose& p, double at, double much = 1);

// ---- the ground -------------------------------------------------------------------------------------------------------------------------------------
/** What the animal lies on, as rings about its trunk, its neck and its head: half as wide, over and under their middle. A second bone where two meet. */
struct Ring { Str bone; Str and_; V3 at{}, r{}; };
void hull(Skel& s, List<Ring> rings);
/** How high the root is once the solver has laid the animal down (its own units), as near as the rings know it. */
double rootOver(const APose& p, const ClipContext& a);
/**
 * The limbs made to fit the ground, last of all: a foot asked for where its arm does not reach is taken as far as it
 * does, and a blade that would go into the ground is laid on it (not in water: there only the first). `thick`, `wide`: half as thick and as wide as a blade is.
 */
void settle(APose& p, const ClipContext& a, double thick = 0.012, double wide = 0.04);

// ---- blades of flesh --------------------------------------------------------------------------------------------------------------------------------
struct Web { Str part; List<Str> bones; V3 root{}; List<V3> ends; Of<double(int i)> r; double thick = 0; double from = 0.12; double notch = 0.14; double k = 0.01; };
/** A fan of toes with skin between them, drawn on the left side: from its root to the ends of the toes, one after the other. */
void web(Flesh& f, const Web& o);
struct OarAt { V3 p{}; double w = 0; };
struct Oar { Str part; List<Str> bones; List<OarAt> at; V3 lead{}; double thick = 0; double edge = 0; double k = 0.014; };
/** A long oar, drawn on the left side: its line from the wrist to its end, half as wide as `w` there, its leading edge thick and rounded, its trailing one thin. `lead` is the way to the leading edge. */
void oar(Flesh& f, const Oar& o);

// ---- things of rubber -------------------------------------------------------------------------------------------------------------------------------
/** A ball sewn of gores, one after the other in these colours, its poles along `y`. */
void gores(Kit& k, const List<Str>& channels, const Vec3& c, double r, const Vec3& y, const Skin& skin);
/** A tyre along a closed line that lies in a plane with the normal `z`, in `parts` pieces of these colours by turns. */
void tyre(Kit& k, const List<Str>& channels, int parts, const List<Vec3>& mid, const Vec3& z, double r, const Skin& skin);

}  // namespace fx::animals::flippers
