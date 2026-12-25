#pragma once
#include "kit.h"
#include "pose.h"
#include "prowlers.h"

/** What the possum and its pouched kin, the platypus, and the meerkat with the mongooses share: bodies and legs of several kinds round the heads of `prowlers.h`, faces, a skin to glide on, little ones that ride along, a tail to lean on. */
namespace fx::animals::pouched {

using prowlers::Band;
using prowlers::Build;
using prowlers::UP;

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
/** `Frame` and `FrameLook extends Frame`, in this order. */
struct Frame {
  List<Band> bands;
  /** Neck widths at its root, its middle and behind the skull [side, up, down]. */
  std::array<V3, 3> neck{};
  /** Thickness of the legs (1: a forearm of 2.6 cm half width) and of the muscles on them. */
  double leg = 1;
  double muscle = 1;
  /** The haunch against the rest of the leg: a hopper's is a wheel. */
  double haunch = 1;

  double fat = 0;
  double paw = 1;
  bool hands = false;
  /** The tail's half width along it. */
  Fn<Radius(double f)> tail;
  double cell = 0.0112;
  /** Draws its own head. */
  bool headless = false;
};
using FrameLook = Frame;
/** Trunk, neck, head, legs and tail, hung on the joints: as `body` of `prowlers.h` does it, with other legs. */
void frame(Kit& k, const Build& m, const FrameLook& o);
struct LegLook { double leg = 1, muscle = 1, paw = 1, fat = 0; bool hands = false; double haunch = 1; };
/** Legs that stand on a whole sole, on long hopping feet, or on their toes with the heel in the air: whichever the joints say. */
void legs(Kit& k, const LegLook& o);
struct TalonLook { double fore = 1, hind = 1, thick = 0.0042; bool hands = false; };
/** Claws on every toe `legs` has drawn. */
void talons(Kit& k, double u, double len, const TalonLook& o = {});

// ---- faces -----------------------------------------------------------------------------------------------------------------------------------------
struct Shells { double cup = 0.62, thick = 0.009; };
struct Visage {
  double iris = 0.98;
  double pupil = 0.62;
  Str shape = "round";
  double glint = 0.3;
  double rim = 0.22;
  /** Canines: how long (1), and the teeth behind them; how many on each side. */
  double fang = 1;
  double teeth = 1;
  int many = 5;
  double whiskers = 1;
  Shells ears;
};
/** What is not skin on a head that `head` of `prowlers.h` has drawn: eyes, ears, nose, teeth, tongue, whiskers. */
void visage(Kit& k, const Build& m, const Visage& o = {});
/** Its ears by the numbers of its face: round shells, or long and pointed ones by `tip` (over 1 with the widest place further up). */
void shells(Kit& k, const Build& m, const Shells& o = {});
struct LongerWay { double gap = 0.028, wide = 0.015, rise = 0.3, seed = 5; Fn<Vec3(const Vec3& p, const Vec3& n)> way; };
/** Longer hair where `where` says (a bib, a ruff, trousers): `on` is what the paint calls it. */
void longer(Kit& k, const Str& on, const Fn<double(const ShagAt& p)>& where, double len, const LongerWay& o = {});

// ---- a skin to glide on ----------------------------------------------------------------------------------------------------------------------------
/** The bones of it, three along each flank; `w` how broad the body is there. */
void sailBones(Skel& s, double w);
/** The skin itself, from the wrist to the ankle: a frill along the flank as it stands, thrown wide by its bones in the air. 'sail' and 'under' to the paint. */
void sail(Kit& k);
/** That skin thrown open, `k` of the way (nothing on one that has none). */
void spread(APose& p, double k, double flap = 0);

// ---- little ones that ride along -------------------------------------------------------------------------------------------------------------------
/** One that rides: the bone it holds on to, where its middle is, which way it looks (degrees to the left), how big it is (1: a head of 3 cm half width). */
struct Rider { Str on; V3 at{}; double left = 0, up = 0, size = 1; };
void riderBones(Skel& s, const List<Rider>& all);
/** Drawn: a ball of fluff that holds on with all it has, a head on it with a pointed face, ears, eyes. To the paint they are 'young' and 'youngFace'; ears, noses and eyes go by channels of their own. */
void riders(Kit& k, const List<Rider>& all);

// ---- up on two legs --------------------------------------------------------------------------------------------------------------------------------
/** The trunk brought to stand on straightened hind legs, `up` degrees from as it stands on four, its weight over its soles; `crouch` 0 to 1 how far the knees are bent, `tip` how far it is up on its toes (degrees). The head is left to look where it looks. */
void erect(APose& p, const ClipContext& a, double k, double up, double crouch = 0.1, double ahead = 0, double tip = 0);
/** A bone turned to the left about the upright, whichever way it points: for a neck on a trunk that stands. `up` is how far its nose end is tipped up by all there is before it. */
inline APose& yaw(APose& p, std::string_view bone, double up, double left) { return p.turn(bone, up).turn(bone, 0, left).turn(bone, -up); }
/** The tail put down behind as a third leg: its end on the ground so far (leg lengths) behind the heels, in one bend, `k` of the way. */
void prop(APose& p, const ClipContext& a, double k, double behind = 0.9, double left = 0);
struct HandWay { double curl = 60, splay = 0; };
/** A hand on its own body: the place on the standing animal it is laid on, `off` out from there. */
void onBody(APose& p, const ClipContext& a, std::string_view id, std::string_view bone, const V3& at, double k = 1, const HandWay& o = {});

// ---- voices ----------------------------------------------------------------------------------------------------------------------------------------
/** A voice: when it sounds [at, how long], how wide it opens, and how it holds itself for it: the nose up (under 0: thrust forward and low), the body jerked by every one, a tremble. */
struct Voice { Str label; List<V2> beats; double gape = 0, up = 0, jerk = 0, shake = 0, ears = 10, end = 0; };
AnimalClip call(const Voice& v);
List<V2> beats(int n, double first, double gap, double len);

}  // namespace fx::animals::pouched
