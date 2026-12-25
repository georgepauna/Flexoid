#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "wear.h"

/** What deer and antelopes have in common: a light body on dry legs, a neck carried up, a wedge of a head with something on it, and how all that goes. A species says `using namespace cervids;`. */
namespace fx::animals::cervids {

// ---- the frame ------------------------------------------------------------------------------------------------------------------------------------
/** The proportions of one of them, worked out from its sliders. All but `hang` and `lean` are factors; as they are here it is a red deer hind. */
struct Look {
  double legs = 1, trunk = 1, neck = 1, tail = 1;
  /** The head: its size, how steeply it hangs (degrees), how long its muzzle is, how far that droops over (0), how wide it is, how bowed its profile (0; under 0 dished). */
  double head = 1, hang = 36, long_ = 1, droop = 0, snout = 1, roman = 0;
  /** The neck turned up (over 0) or down about its root, degrees; how thick it is. */
  double lean = 0, throat = 1;
  /** The trunk: how wide, how deep before, how full behind; a hump on the withers and a rump over the back (reference units). */
  double bulk = 1, deep = 1, belly = 1, hump = 0, croup = 0;
  /** How thick its bones are, and how broad its hooves. */
  double bone = 1, hoof = 1;
  /** The ears, and how high they are held (1 up, 0 level to the sides, as under antlers); the eyes. */
  double ears = 1, perk = 1, eyes = 1;
};

/** A place of the head: to the side, off it (to the forehead), along it (from the poll to the lips). Its size is in it; the muzzle's length and droop too. */
using OnHead = Fn<V3(double x, double b, double a)>;
OnHead headOf(const Skel& s, const Look& l);
/** The way back, for the paint: from [y, z] to [off it, along it]. */
Fn<V2(double y, double z)> headBack(const Skel& s, const Look& l);
/** Directions of the head: along it, and off it. */
struct HeadWays { Vec3 along, up; };
HeadWays headWays(const Look& l);

/** The joints of a species; its jaw, its eye and its ear are put in by `graceful`. */
using Joints = QuadJoints;
/** Where the eye is on the head, and the root, the middle and the tip of an ear (to its size, from the root: out, up, ahead). */
inline constexpr V3 EYE{0.0335, 0.0245, 0.096};
struct EarPoints { V3 root, mid, tip; };
inline constexpr EarPoints EAR{{0.032, 0.026, 0.004}, {0.058, 0.05, -0.022}, {0.118, 0.106, -0.04}};
Skel graceful(const Joints& J, const Look& l);

// ---- the body -------------------------------------------------------------------------------------------------------------------------------------
/** The proportions of the one that is being dressed. */
const Look& lookAt(const Kit& k);
/** The trunk, the neck and the four legs. */
void frame(Kit& k, const Look& l);
/** The skull and the muzzle: a dry wedge, big hollows for the eyes, a small soft mouth. */
void skull(Kit& k, const Look& l);
/** Finer cells for the feet and the head. */
void finer(Kit& k, const Look& l);
/** A short tail, its root in the rump. */
void scut(Kit& k, const Look& l, double r, double tuft = 0.02, double thin = 0.25);

// ---- eyes, ears, nose and feet ----------------------------------------------------------------------------------------------------------------------
struct FaceOptions { double lid = 14, slant = -8; bool hairs = true; double pad = 1, earWide = 1, round = 0; bool horned = false; };
/** Everything on the head that is not skin but horn: big wet eyes at its sides, leaves for ears, the pad of the nose. */
void face(Kit& k, const Look& l, const FaceOptions& o = {});
struct HoofOptions { double size = 1, splay = 7; Str channel = "hoof"; };
/** Cloven hooves, each half a pointed shoe, and the two small ones behind. */
void hooves(Kit& k, const Look& l, const HoofOptions& o = {});

// ---- what grows on the head -----------------------------------------------------------------------------------------------------------------------
struct Bough {
  /** The left one, from its root to its tip. */
  List<Vec3> line;
  /** Half its width along it (0 to 1): one, or across and to its front. */
  Fn<Girth(double f)> r;
  /** Which way its front is (for one that is flat: across the blade). */
  Vec3 front{0, 0, 1};
  /** Furrows along it (how deep, how many), rings round it (how many, how deep). */
  double furrow = 0, furrows = 5;
  double rings = 0, deep = 0.14;
  /** Its section turned round on the way, in rounds, and a keel on it: a screw. */
  double screw = 0, keel = 0;
  int steps = 10, cols = 10;
  /** How pale it is at its two ends, 0 the dark root to 1 the polished tip. */
  V2 pale{0, 1};
  double seed = 0;
  /** What the paint is told: `<on>:<how pale>` (0 to 9). */
  Str on = "bone";
};
struct Grown { Curve line; Fn<double(double f)> r; int side; Skin skin; };
/** Every bough drawn on a kit, for what is hung on them. */
List<Grown>& boughs(const Kit& k);
/** One bough of horn or bone, on both sides or on one (`only` 1 or -1): a furrowed or ringed section carried along a line. It is painted by the species (`Spot.on`), from its root to its tip. */
void bough(Kit& k, const Bough& o, int only = 0);
/** A bead of bone or horn, of the same paint. */
void pearl(Kit& k, const Vec3& at, const Size3& r, double pale = 0.35, std::string_view on = "bone");
/** The burr round the root of an antler, a wreath of pearls. */
void burr(Kit& k, const Vec3& at, const Vec3& way, double r, int n = 13);
/** How the paint does horn and bone: from the dark root (0) to the pale tip (1), the furrows darker. None if it is not that. */
Opt<double> paled(std::string_view on);

struct Ridge { Vec3 p, up, on; };
/** The ridge of the neck, from the withers (0) to the poll (1): a point of it, the way out of it, the way on. */
Fn<Ridge(double f)> crest(Kit& k, const Look& l);
/** One strand of hair: flat, thickest a third of the way down, ending in a point. */
void strand(Kit& k, Sink& sink, const Vec3& a, const Vec3& d, double len, double wide, const SkinAt& skin, double droop = 0);
struct BrushOptions { int n = 0; double from = 0, len = 0, wide = 0, spread = 0, thin = 0; };
/** The hairs of the tail, all round it from `from` of its length to its end, dark above and pale below where the paint says so. */
void brush(Kit& k, const BrushOptions& o);
struct Throat { Vec3 p, out; };
/** The other side of the neck, its throat, from the chest (0) to the jaw (1): a point of it, the way out of it. None where the chin hangs before the throat. */
Fn<Opt<Throat>(double f)> gullet(Kit& k, const Look& l);
/** Bones of the neck by how far along it a thing is. */
Fn<Skin(const Vec3& p)> neckSkin(const Kit& k);

// ---- how things are put on them ---------------------------------------------------------------------------------------------------------------------
/** A place on them and the way out there. */
using On = RingPoint;
struct TapeOptions {
  Of<double(double f)> wide;
  double thick = 0;
  double off = 0.002;
  /** 0: by how many points there are. */
  int n = 0;
  SkinOpt skin;
  bool trunk = true;
  /** Through the places themselves, `out` the way out at all of them (default: the skin's under them). */
  bool free = false;
  bool round = false;
  Pt out;
};
/** A flat strap on the skin along a line of places near it. Gives back its points, for buckles, beads and bells. */
List<On> tape(Kit& k, std::string_view channel, const Pts& pts, const TapeOptions& o);
/** A ring of wire round an axis. */
void hoop(Kit& k, std::string_view channel, const Vec3& at, const Vec3& axis, double r, const Girth& wire, const Skin& skin, double flat = 1);
void stud(Kit& k, std::string_view channel, const On& q, double r, const Skin& skin, double high = 0.5);
/** A round bell on a strap, with its slit and the lip round it. */
void bell(Kit& k, std::string_view metal, std::string_view dark, const On& q, double r, const Skin& skin);
struct LanternLook { Str metal, light; };
/** A lantern that hangs by its ring from `at`: a roof, four posts, a light behind glass, a floor. */
void lantern(Kit& k, const Vec3& at, double r, const Skin& skin, const LanternLook& c);
/** A tassel that hangs from `at`: a head, a tie, a skirt of threads. */
void tassel(Kit& k, std::string_view channel, std::string_view tie, const Vec3& at, double len, double r, const SkinAt& skin, const Vec3& way = {0, -1, 0});
/** A leaf: pointed, folded along its middle. */
void leaf(Kit& k, std::string_view channel, const Vec3& a, const Vec3& d, double len, double wide, const SkinAt& skin, const Pt& face = {});
/** Two skins in one, `t` of the second. */
Skin mixSkin(const Skin& a, const Skin& b, double t);
/** Cloth over the haunches and shoulders goes with them a little: the lower, the more. */
Fn<Skin(const Vec3& p)> loose(Kit& k);
Fn<Skin(const Vec3& p)> drape(Kit& k);

/** The trunk's outline laid flat, to cut cloth and leather by. */
struct Back {
  struct Side { List<RingPoint> path; Doubles len; int wide = 0; };
  double from = 0, to = 1;
  /** Its left and its right side at so many places along it. */
  List<std::array<Side, 2>> cuts;
  /** A place `z` along it and `s` down from the ridge of the back (over 0 on its left). With `hang` it goes straight down from its widest place. */
  On at(double z, double s, bool hang = false) const;
 private:
  On one(int i, double s, bool hang) const;
};
Back backMap(Kit& k, double from, double to, int n = 9);
struct PanelOptions { bool hang = false; Str hem; Opt<double> hemWide; Fn<Skin(const Vec3& p)> skin; };
/** A piece laid on the back: `fn` says for its two ways (0 to 1 each) where it is ([z, s, how high over the skin]); its edges go down by `thick`, a `hem` runs round it. Gives back its points. */
List<List<On>> panel(Kit& k, const Back& m, std::string_view channel, const Fn<V3(double a, double b)>& fn, int na, int nb, double thick, const PanelOptions& o = {});

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
/** The clips of a species: its plan's, what all of this family do, and its own over them; each with the hoof under its fetlock and what hangs on it coming after. */
OwnClips clipsOf(const OwnClips& mine);
inline constexpr auto clip = clipOf;
/** How one of them carries itself, with what is not said. */
struct Own { double neck, head, tail, tailRun, curl, wag, wagRate; };
Own M(const ClipContext& a);
/** What it has on its head, as far as a pose has to know: how far out that stands (0 none, 1 a full rack). */
double armed(const ClipContext& a);

/** Each has its way of going: a light long walk, a trot that floats, a gallop with the back in it. */
const Named<Gait>& GOING();
/** `drop`: how far a fetlock gives under its load, degrees (each gait has its own). */
struct GoWay { double much = 1; bool back = false; double side = 0, turn = 0; Opt<double> drop; };
/** A gait with the weight coming down through it: each fetlock gives under its load. */
void go(APose& p, const ClipContext& a, std::string_view name, double u, const GoWay& o = {});
/** A leg that is off the ground goes with the trunk, `k` of the way: call it when the trunk is where it will be. `o` is where the foot is from where it hangs under a standing body. */
void fly(APose& p, const ClipContext& a, std::string_view id, double k, const LegSet& o = {});
/** Turned up on its hind legs by so many degrees (under 0: down before) about the hips, which stay over the hind feet. */
void heave(APose& p, const ClipContext& a, double deg);
/** One ear turned to a sound, from `a` to `d` seconds. */
APose& listen(APose& p, double t, char side, double turn, double a, double d, double back = 0);
/** The tail flicked up and to the sides, at `at` seconds. */
APose& flick(APose& p, double t, double at, double much = 1);
/** The jaw goes round sideways as it chews: `at` in rounds. */
APose& chew(APose& p, double at, double much = 1);
/** Down on its knees before, `k` of the way, the rump still up. */
void kneel(APose& p, const ClipContext& a, double k, double late = 0.18);
/** Lying as what has hooves lies: the forelegs folded under the breast, over on one haunch with the hind ones to the other side. */
void couch(APose& p, double k);
/** From standing (0) over the knees (0.45) to lying (1): down with the forehand first, up with it last. */
void settle(APose& p, const ClipContext& a, double s);
/** The head put down so that what it wears on it points ahead, `k` of the way. */
void present(APose& p, const ClipContext& a, double k, double low = 1);
/** The stag's roar, or a short bark for whatever has no great voice. */
void roar(APose& p, double t, const ClipContext& a);
void bark(APose& p, double t, const Doubles& at, double wide = 24);
/** How high (leg lengths) this body gets that is `T` of its clip's seconds in the air, if it falls as things do; not over `cap`. */
double flight(const ClipContext& a, double T, double cap);
/** In the air, off the ground at `from` and down at `to` seconds, 0 to 1 to 0 as a thing thrown up goes. */
inline double thrown(double t, double from, double to) { const double v = clamp((t - from) / (to - from), 0, 1); return 4 * v * (1 - v); }

const OwnClips& CERVID();

}  // namespace fx::animals::cervids
