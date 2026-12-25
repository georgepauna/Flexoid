#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "paint.h"
#include "pose.h"

/** What the small prowlers of the night have in common, the raccoon and the badger with their kin and the hedgehog: low bodies, feet with five toes, a face drawn from a few numbers, fur in clumps; and how they stand up, sit and use their hands. */
namespace fx::animals::prowlers {

// ---- the face --------------------------------------------------------------------------------------------------------------------------------------
/** A head in its own units (from the head's joint, before it has its size): a skull, cheeks, a muzzle `long_` ahead of `base`, and where things sit on it. Forms along the muzzle are given by how far along it they are, 0 to 1. */
struct Face {
  /** Half widths, and the middle of it [up, ahead]. */
  V3 skull{};
  YZ at{};
  struct Cheek { V3 at{}, r{}; } cheek;
  /** How far the brows stand out (1). */
  double brow = 1;
  double base = 0;
  double long_ = 0;
  /** Where it is, and half its width and height there. */
  struct Snout { double along = 0, up = 0, wide = 0, over = 0, under = 0; };
  List<Snout> muzzle;
  struct Chin { double along = 0, up = 0, wide = 0, high = 0; };
  List<Chin> jaw;
  /** The corner of the mouth, as far along as the muzzle goes (under 0: behind its base), and its height there and at the tip. */
  V3 lips{};
  V3 eye{};
  double eyeR = 0;
  V3 dir{};
  double lid = 14;
  double slant = 0;
  /** The ear's root, the way it goes, how long and how wide it is, which way it opens, how pointed it is. */
  struct Ear { V3 at{}, way{}; double len = 0, wide = 0; V3 face{}; double tip = 0; } ear;
  /** The nose: up, half width; and how far it stands out past the muzzle. */
  V3 nose{};
};
/** The numbers of one animal, for its flesh, its paint and its parts alike: joints with their proportions, and its head. */
struct Build {
  QuadJoints q;
  double hs = 1;
  Face F;
  /** The muzzle as long as the slider has it, and the head's own places. */
  double long_ = 0;
  /** The tail's length. */
  double far = 0;
  V3 h(double x, double y, double z) const { return {x * hs, q.head[0] + y * hs, q.head[1] + z * hs}; }
  V3 h(const V3& p) const { return h(p[0], p[1], p[2]); }
  /** Along the muzzle, 0 its base and 1 its end. */
  double z(double f) const { return F.base + long_ * f; }
};
struct Make {
  Fn<QuadJoints(const Traits& t)> joints;
  Fn<Face(const Traits& t)> face;
  /** How big heads are drawn. */
  double big = 1.2;
  /** The least its first tail bone may be long: with a short tail on a round rump the second joint would be inside, and the solver takes the rump's thickness there for the tail's. */
  double root = 0;
};
/** Everything about one animal's measures, worked out once. */
const Build& build(const Traits& t, const Make& make);
/** Its bones: the plan's, with a joint for the fingers of each forefoot and one for the tongue. */
Skel bones(const Build& m);
/** The head from its numbers: skull, cheeks, brows, the muzzle over a jaw of its own, and the slit between them. */
void head(Kit& k, const Build& m);
/** How far it is from the line of the mouth, in head units: for the dark of the lips. */
double lipLine(const Spot& p, const Build& m);

const Rec<ChannelLook>& PROWL_CHANNELS();
struct FacePartsLook { double iris = 0.98, pupil = 0.62, fang = 1, whiskers = 1, glint = 0.3, rim = 0.22; };
/** What is not skin on a head: eyes, ears, the nose, teeth, tongue and whiskers. */
void faceParts(Kit& k, const Build& m, const FacePartsLook& o = {});

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
/** One place along the trunk: by a joint and so far ahead of it, how high the back is over that joint, how deep the belly under it, half the width. */
struct Band { Str joint; double ahead = 0, over = 0, under = 0, wide = 0; };
struct BodyLook {
  List<Band> bands;
  /** Neck widths at its root, its middle and behind the skull [side, up, down]. */
  std::array<V3, 3> neck{};
  double fat = 0;
  /** Thickness of the legs (1: a forearm of 2.6 cm half width), of their muscles, and the feet. */
  double leg = 1;
  double muscle = 1;
  double paw = 1;
  /** The forefeet are hands with fingers of their own (`fingers`), and need no toes in the skin; `web` between the toes. */
  bool hands = false;
  bool web = false;
  /** The tail's half width along it, 0 to 1. */
  Fn<double(double f)> tail;
  double cell = 0.0115;
};
void body(Kit& k, const Build& m, const BodyLook& o);
struct LegLook { double leg = 1, muscle = 1, paw = 1, fat = 0; bool hands = false, web = false; };
/** Short legs with the muscle high up, a wrist and a heel near the ground, and feet with five toes on their whole sole. */
void legs(Kit& k, const LegLook& o);
struct ClawLook { double fore = 1; bool web = false; double hind = 1, thick = 0.0042; bool hands = false; };
/** Claws on every toe. `fore` how much longer those of the forefeet are. */
void claws(Kit& k, double u, double len, const ClawLook& o = {});
/** Hands: five long fingers spread on the ground before each palm, on a bone of their own so that they can close, with a small claw each. */
void fingers(Kit& k, double u, double len = 0.05);

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, -0.5 to 0.5, to be added to the place or the angle where one colour gives way to the next. */
double jag(const Spot& p, double gap, double seed = 0);
/** The same for a border across the form (a stocking's top, a ring of the tail): teeth side by side round it. */
double fringe(const Spot& p, double n, double seed = 0);
/** Which way the hair lies, for the pen: back over the head from the nose, and down where the body faces ahead (left to themselves the strokes run together in a star there). */
void combed(Spot& p, const Build& m);
struct FurLook {
  /** 1 a raccoon's; under 0.15 none is drawn. */
  double fur = 1;
  /** The tail's: length of its locks, 0 for none; how far they stand out. */
  double tail = 0;
  double tailRise = 0.14;
  /** Points at the cheeks. */
  double cheeks = 1;
  /** Clumps over the back and the flanks, how thickly. */
  double back = 0.85;
};
/** Fur in flat clumps over the trunk, one over the next, fringes under the belly, the throat and behind the legs, points at the cheeks, and the brush of the tail. */
void fur(Kit& k, const Build& m, const FurLook& o);
/** How much further along than its root the part of a brush `l` thick that shows lies (rows of locks cover each other like tiles, so rings are asked for there: `p.on` is 'brush'). */
double showing(const Build& m, double l);
/** Hair of its own colour: a crest along the back, tufts in the ears. `on` is what the paint calls it. */
void tufts(Kit& k, const Build& m, const Str& on, double len = 1);

// ---- how they stand up, sit and use their hands ----------------------------------------------------------------------------------------------------
/** To be called once by a species' `parts`, for `settle`: some points of the skin with the bones that move them. */
void remember(Kit& k);
/** Where the bones are in a pose as it is so far, in the animal's own units. */
class Now {
  const APose& p;
  List<Quat> q;
  List<Vec3> o;
 public:
  Now(const APose& p, const ClipContext& a);
  /** Where a place of the standing animal has come to that goes with a bone (its joint, if none is given). */
  Vec3 at(std::string_view bone, const Pt& place = {}) const;
  double lowest() const;
};
/** The trunk let down or lifted until its lowest place is on the ground, `k` of the way. */
void settle(APose& p, const ClipContext& a, double k = 1, double sink = 0.02);
/** A foot brought to a place, `k` of the way from where it stands; a hand hangs from its arm, `curl` degrees from as it stands on the ground. */
void reach(APose& p, const ClipContext& a, std::string_view id, const Vec3& to, double k = 1, const LegSet& o = {});
struct HandsWay { double ahead = 0, up = 0, apart = 0, curl = 40, splay = 12; };
/** Both hands somewhere before it: `ahead` and `up` from between the shoulders, `apart` from the middle, in leg lengths as the world has them (turned with `p.left` only). `own` moves one of them (1 the left): out, up, ahead. */
void hands(APose& p, const ClipContext& a, double k, const HandsWay& at, const Fn<V3(int side)>& own = {});
/** What is wanted of a pose that no solver sees to: no part of the trunk or the head in the ground, and no foot asked for further than its leg is long (it leaves the ground instead). */
void tidy(APose& p, const ClipContext& a, double sink = 0.018);
/** A clip that is seen to in that way. */
AnimalClip tidied(const AnimalClip& c);
struct UprightWay { double lean = 0, crouch = 0.3, tip = 0, ahead = 0; };
/** Up on its hind legs, `k` of the way: `lean` past upright (under 0: stooped), `crouch` with the knees bent (0 to 1; 0.3), on the `tip` of its toes (degrees). The hips are put over the feet and the head looks ahead. */
void upright(APose& p, const ClipContext& a, double k, const UprightWay& o = {});
/** On its rump with its back up and its soles on the ground before it, `k` of the way: how a small beast sits to use its hands. */
void squat(APose& p, const ClipContext& a, double k, double up = 58);

/** The fingers closed, degrees (over 90 a fist), of both hands or of one ("Left", "Right"). */
inline APose& grip(APose& p, double deg, const Str& side = "") { return side.empty() ? p.both("Fingers", deg) : p.turn(side + "Fingers", deg); }
inline AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** Up on the hind legs for a look round, and down again: `RiseUp`, `Upright` and `DropDown`; `tall` stretches the neck. */
OwnClips standing(const Str& label, double tall = 0);
/** Cowering: so much tail does not go between legs as short as these, it hangs behind them. */
AnimalClip SCARED();
/** Asleep in a ring, the nose by the tail: the plan's two clips, curled up. */
OwnClips CURLED();
/** Sitting as a small bear does, on its rump with its hands in its lap. */
OwnClips SITTING();
AnimalClip JUMP();
/** Digging: the forefeet rake the earth under the chest one after the other, the head low beside them; now and then the hind feet kick it out behind. */
AnimalClip DIG();

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
inline constexpr Vec3 UP{0, 1, 0};
/** Cloth made to the body: sections of it from behind forward, the outside of the garment and which way is out, by row and by place round it. */
struct Shell { Sheet grid, nor; List<List<Skin>> skin; bool closed = true; double thick = 0; };
struct ShellLook {
  double thick = 0;
  double off = 0.003;
  /** Leaves it open: degrees from the top, over 0 to the left. */
  Fn<V2(double f)> arc;
  int rows = 20;
  double cols = 36;
  /** How far it goes out over the shoulders and the thighs. */
  double most = 0.05;
  Fn<double(double f, double deg)> flare;
};
/** A garment round the trunk along `line` (points inside it, from the loin forward). It goes over the shoulders and the thighs as far as they stand out (`most`), and the legs come out of it below. `arc` leaves it open: degrees from the top, over 0 to the left. */
Shell shell(Kit& k, const Pts& line, const ShellLook& o);
struct BandLook { double lift = 0; Opt<std::array<int, 2>> cols; Str lining; };
/** Some of the rows of a garment in one colour; `lift` over the rest, `cols` of the way round only. One that is open shows its lining. */
void band(Kit& k, const Str& channel, const Shell& s, const std::array<int, 2>& rows, const BandLook& o = {});
/** Its edges rolled over: the first and the last row, and the two long ones of one that is open ("all", or only the "rows" or the "sides"). */
void hem(Kit& k, std::string_view channel, const Shell& s, double w, std::string_view which = "all");
/** A place on a garment, the way out there, and the bones that move it. */
struct OnShell { Vec3 p, n; Skin skin; };
/** So far along it and round it, 0 to 1 each. */
OnShell on(const Shell& s, double f, double g);
/** A seam that lies on the cloth, from corner to corner ([along, round] as `on` has them). */
void seam(Kit& k, std::string_view channel, const Shell& s, const List<V2>& way, double w, double lift = 0.1);
/** Sleeves to the middle of the forearm, in as many rings of colour as there are channels. (`cuff` "": the first of them.) */
void sleeves(Kit& k, const List<Str>& channels, double thick, double to = 0.4, const Str& cuff = "");
struct LashLook { double wide = 0, thick = 0, off = 0.002; bool trunk = false; Opt<Skin> skin; int n = 18; };
/** A strap laid along the skin through points near it, its face out. */
List<RingPoint> lash(Kit& k, std::string_view channel, const Pts& way, const LashLook& o);
/** A frame to make a thing in: at a place, +Y out of it (`n`), +Z the way `ahead` says. */
Mat4 frameAt(const Pt& p, const Pt& n, const Pt& ahead = {0, 0, 1});
/** A frame moved in its own directions, and a place in it. */
inline Mat4 moved(const Mat4& m, double x, double y, double z) { return m.clone().multiply(Mat4().makeTranslation(x, y, z)); }
inline Vec3 in(const Mat4& m, double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); }
/** A profile for `turned` so many times as big. */
inline List<V2> sized(const List<V2>& prof, double by) { return mapped(prof, [&](const V2& e) { return V2{e[0] * by, e[1] * by}; }); }
/** A ball with corners: a pouch, a bag, a cushion. `square` 0 is a ball. */
void pad(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const SkinAt& skin, double square = 0.6, const Fn<void(Vec3& p)>& warp = {});
/** A turned thing in a frame: `prof` its [half width, height] from below upward. */
void turned(Kit& k, std::string_view channel, const Mat4& m, const List<V2>& prof, const Skin& skin, double cols = 18, const Fn<void(Vec3& p, double a, int i)>& warp = {});
struct PlateLook { double dome = 0; int cols = 24; Fn<double(const Vec3& p, double a)> wave; };
/** A thin plate in a frame, its outline by the angle round it: a leaf, a petal, a shell, a patch. `dome` lifts its middle. */
void plate(Kit& k, std::string_view channel, const Mat4& m, const Fn<double(double a)>& outline, double thick, const Skin& skin, const PlateLook& o = {});
/** A ring of wire. */
void hoop(Kit& k, std::string_view channel, const Mat4& m, double r, double w, const Skin& skin, double squash = 1);
/** A chain hanging from one place to another: links that stand and lie in turn. */
void chain(Kit& k, std::string_view channel, const Vec3& a, const Vec3& b, double sag, double link, const Fn<Skin(const Vec3& p)>& skin);
/** The head's own frame for hats: over the skull between the ears, `r` half as wide as the skull is there. */
struct HatPlace { Vec3 place; double r = 0; Skin skin; Mat4 at(double x, double y, double z) const; };
HatPlace crown(const Kit& k);

/** The sliders they all have, with their own over them. */
Rec<SliderDef> sliders(const Rec<SliderDef>& own = {});

}  // namespace fx::animals::prowlers
