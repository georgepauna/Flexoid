#pragma once
#include "gait.h"
#include "kit.h"
#include "paint.h"
#include "types.h"

/**
 * What the big cats have in common: one body with its weight in front (blades that stand over a long low back, thick
 * legs, big paws, a broad muzzle with its whisker pads and a chin), and how its kinds differ, as numbers (`CatForm`).
 * `lion.cpp`, `tiger.cpp` and `leopard.cpp` are this body with a coat, a mane or a tail of their own; the clips and the
 * things they share are below. (Their files call `bring_animals_clips_quadruped()` first: `CAT_CLIPS` stands on it.)
 */
namespace fx::animals::felids {

/** How a kind of cat differs from the others: factors on the one body, 1 as a lioness has them. */
struct CatForm {
  /** The head against the body, and in it: the muzzle's length, width and depth, the vault of the skull, the cheekbones, the chin, the bridge of the nose (width, and how far it is dished: 0 straight). */
  double head = 1.32;
  double muzzle = 1;
  double wide = 1;
  double deep = 1;
  double dome = 1;
  double cheek = 1;
  double chin = 1;
  double bridge = 1;
  double dish = 0;
  /** The eye: out, up, ahead (in the head's own units) and how big. */
  V3 eye{0.0425, 0.0575, 0.1165};
  double eyeR = 0.0158;
  /** The neck, the chest, the belly (over 1 it hangs, under 1 it is drawn up as a greyhound's), the haunch, the bones of the legs, the paws. */
  double neck = 1;
  double chest = 1;
  double belly = 1;
  double haunch = 1;
  double bone = 1.1;
  double paw = 1.25;
  /** The tail's thickness at its root and at its end. */
  V2 tail{1, 1};
  /** How much fur stands on the skin, reference units. */
  double fat = 0;
};

/** The sliders every one of them has. */
const Rec<SliderDef>& CAT_SLIDERS();
/** What the sliders make of a kind's form: `formed(t, {.head = 1.36, .muzzle = 0.94})`. */
CatForm formed(const Traits& t, const CatForm& f = {});
/** The size its head is drawn at: more than life, and more yet in a cartoon. */
double headOf(const Traits& t, const CatForm& f);
/** How far ahead of the head's joint the muzzle ends, in the head's own units. */
double snout(const Traits& t, const CatForm& f);

Skel catSkeleton(const Traits& t, const CatForm& f);
/** The body in one skin. */
void catFlesh(Kit& k, const CatForm& F);

struct CatLook {
  /** The pupil: a big cat's is 'round', a lynx's a 'slit'. */
  Str pupil = "round";
  double lid = 38;
  double slant = 18;
  /** The ear: 'round', or pointed with a tuft on it ('tufted'). */
  Str ear = "round";
  double earBig = 1;
  /** The upper fangs against the usual ones: a sabre-tooth's are 4. */
  double fangs = 1;
  /** Where the ears sit, moved out and up. */
  V3 earAt{};
};
/** Eyes, ears, nose, teeth, tongue, whiskers and claws. */
void catParts(Kit& k, const CatForm& F, const CatLook& o = {});
struct CatFur { double tail = 0, cheeks = 0; };
/** Long fur, where a thick coat has it: the bib, the belly, behind the elbows and the thighs, along the tail. `much` is its length against a snow leopard's. */
void catFur(Kit& k, const CatForm& F, double much, const CatFur& o = {});
const Rec<ChannelLook>& CAT_CHANNELS();

// ---- paint ---------------------------------------------------------------------------------------------------------------------------------------
struct BrushOptions {
  bool mirrored = false;
  double belly = 0.4;
  double soft = 0.25;
  double blunt = 0.08;
  /** 0, 1 or 2; -1 from nowhere. */
  int seen = -1;
};
/** A stroke of a brush along a line on the animal, 0 to 1: `wide` at its thickest (at `belly` of its length), out to a point at both ends. `mirrored`: on both sides of it. `seen` along an axis (0, 1, 2), it lies wherever the line is in front of or behind from there. */
double brush(const Spot& p, const List<V3>& line, double wide, const BrushOptions& o = {});
/** The heights and lengths a coat is laid out by, from the joints: the back and the belly, the flank and the armpit. */
struct Lay { double top = 0, low = 0; YZ hind{}, fore{}, neck{}; double elbow = 0, knee = 0; };
const Lay& layOf(const Traits& t, const CatForm& F);
struct StripeOptions { double gap = 0.052, fat = 1, reach = 1, seed = 0; };
/**
 * A tiger's stripes, 0 to 1. Each is one stroke of a brush laid over the back and down the side, thick in its middle
 * and out to a point, some of them split into two that meet again, some coming up from the belly between the others.
 * Behind the flank they turn with the haunch until they lie across the leg, as the skin has them. `gap` from one to the
 * next (reference units), `fat` how thick (1), `reach` how far down they come (1).
 */
double tigerStripes(const Spot& p, const Lay& J, const StripeOptions& o = {});
/** Rings round a tail, wider towards its end, not quite closed underneath; the end itself dark. */
double tailRings(const Spot& p, double n, double fill = 0.45, double tip = 0.93, double seed = 0);
/** The head's own space, for the paint: from its units to a place on the animal as it stands (`h`), its size, and where the muzzle ends. */
struct HeadSpace { Kit::Local h; double hs, L; };
const HeadSpace& headSpace(const Traits& t, const CatForm& F);
/** What is not skin and looks the same on all of them: true if it was that. */
bool catTags(Spot& p, const Rec<RGB>& c);
struct FaceMarks {
  double white = 1;
  /** The line from the eye, 0 for none, and where it goes: to the 'nose' or to the 'mouth'. */
  double tear = 1;
  std::string_view tearTo = "nose";
  double dots = 1;
  double brow = 1;
  double lips = 0.9;
};
/** What every big cat has in its face: a pale chin and lips, pale places over and under the eyes, a dark line from the eye to the nose, rows of dark dots the whiskers grow from. Of the colours it takes `light`, `dark` and `mouth`. */
void catFace(Spot& p, const Rec<RGB>& c, const HeadSpace& at, const CatForm& F, const FaceMarks& o = {});

// ---- spots: strewn over the skin itself, each with its own way of lying -----------------------------------------------------------------------------
/** A place of the skin a mark could be put on. */
struct Bare { std::string_view part; double s, round, x, y, z; V3 n; };
/** What goes there: how far from the next mark's middle, how big it is, and what kind; `fill` is how big the dots are that are strewn where there is room between them (0: none). */
struct Sown { double gap = 0, r = 0; int kind = 0; double fill = 0; };
/** What a place of the coat has (`std::nullopt`: nothing there). */
using Sow = Fn<Opt<Sown>(const Bare& q)>;
/** The skin kept for its marks (call it in `parts`): a coat may be painted again with other colours or another seed when the kit is long gone. */
void sowOn(Kit& k);
/**
 * The marks at a place: [the dark of them, the tinted middle of a rosette], 0 to 1 each. Kinds: 0 a solid spot, 1 a
 * leopard's rosette (three or four dabs round a darker middle), 2 a jaguar's (bigger, angular, dots in it), 3 a snow
 * leopard's (a wide smoky ring).
 */
V2 marks(const Spot& p, const Traits& t, const Sow& sow);

// ---- how a big cat moves ----------------------------------------------------------------------------------------------------------------------------
// (`catClip` is `clipOf`)
/** The gaits: a long loose walk with the hips swinging, a stalk with the belly at the ground, a gallop that folds and opens the whole back; and a cheetah's, that is in the air more than half of the time. */
const Rec<Gait>& CAT_GAITS();
/** The points of the blades: up as the weight comes on their leg, and high over the back when the body hangs low between them. */
void blades(APose& p);
/** The end of the tail flicks by itself, whatever the rest of it does: the last of its bones turned to a side. */
void flick(APose& p, double a, double up = 0);
/** The body turned nose up about its hips, which stay where they are: rearing, climbing, a paw high up on a tree. `sink` lets the hips down, in leg lengths. */
void rear(APose& p, const ClipContext& a, double deg, double sink = 0);
/** Crouched with its elbows up beside its back and its chin over the ground, `k` of the way. */
void crouch(APose& p, const ClipContext& a, double k);
/** Sitting upright, the tail laid round its feet. */
void sitCat(APose& p, const ClipContext& a, double k);
/** The muzzle to the ground with the forehand let down between bent forelegs, `k` of the way; `over` is how high it stays. */
void stoop(APose& p, double k, double over, double pitch = 30);
/** The legs of a gallop thrown further out and further under than the ground asks, while they are in the air. */
void openStride(APose& p, double u, double much);
/** Every clip of a big cat: the plan's and its own, with the blades moving in all of them. */
const OwnClips& CAT_CLIPS();
AnimalClip withBlades(const AnimalClip& c);
/** What the big ones do besides, to somebody. */
OwnClips bigCat();

// ---- what big cats wear -----------------------------------------------------------------------------------------------------------------------------
/** The things of one are for all three. */
const List<Str>& CATS();
/**
 * Long hair gives way: what is strapped round a body presses it down under itself, so that a collar lies in a mane and
 * is not lost in it, and what is laid on the breast (`Flesh.onto`) lies on the hair. Call it last in `parts`: it is for
 * all that is put on after it, the things every animal wears too.
 */
void combed(Kit& k);
/** The hair pressed down under a ring that is not a strap. */
void pressed(Kit& k, const Vec3& c, const Vec3& z, double wide, const List<RingPoint>& ring, double reach = 0.14);

/** A closed cord: a rim, a hoop, a link. */
void hoop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAlong& skin, int cols = 6, const Vec3& up = {0, 1, 0});
/** A round frame in the plane of a matrix from `facing` (x, y across; z out). (Where this namespace is used, numbers are rounded with `fx::round`.) */
List<Vec3> round(const Mat4& m, double r, double tall = 1, int n = 14, double z = 0);
struct GemOptions { Str set = "gold", stone = "gem"; double tall = 1; };
/** A stone in its setting, on a point of a strap or a plate. */
void gem(Kit& k, const RingPoint& at, double r, const Skin& skin, const GemOptions& o = {});
/** Domed studs along the points of a ring, every one of `at` (0 to 1 round it). */
void studs(Kit& k, std::string_view channel, const List<RingPoint>& ring, const List<double>& at, double r, const Fn<Skin(const Vec3& p)>& skin);
/** A point of a ring by how far round it is, 0 the top, 0.25 the animal's left side. */
RingPoint ringAt(const List<RingPoint>& ring, double f);
/** A strap with a rolled rim along both its edges, `roll` thick (NaN: by how thick the strap is). Returns the ring of its outside. */
List<RingPoint> rimmed(Kit& k, std::string_view channel, std::string_view rim, const Pt& centre, const Pt& normal, const StrapOptions& o, double roll = NaN);
struct LameOptions {
  double wide = 0;
  double thick = 0;
  V2 arc{};
  double off = 0.004;
  double lift = 0;
  bool limbs = false;
  Str rim;
  Fn<Skin(const Vec3& p)> skin;
};
/**
 * A plate bent over the body: a piece of its outline from `arc[0]` to `arc[1]` degrees (0 the top, round by the left),
 * `wide` along it, its hind edge lifted by `lift` over what comes next. Returns the outside of its front edge.
 */
List<RingPoint> lame(Kit& k, std::string_view channel, const Pt& centre, const Pt& normal, const LameOptions& o);
/** The trunk's middle line from the root of the tail (0) to the root of the neck (1), halfway between back and belly: `backLine` ends at the hips and the shoulders. */
List<V3> topLine(Kit& k, double from, double to, int n = 7);
/** The bones that move cloth over a haunch: those of the trunk and, where it lies on a thigh, that thigh's too, gone over softly along the body, so that a knee that comes up lifts the cloth and does not come through it. */
Fn<Skin(const Vec3& p)> draped(Kit& k);
/** While this is there, the body is measured over the thighs and the shoulders too, and what lies on it is moved by `draped`. */
class Over {
  Kit& k;
  decltype(Kit::ringBy) ring;
  decltype(Kit::trunkAt) trunkAt;
 public:
  Over(Kit& k, double loose);
  ~Over() { k.ringBy = std::move(ring), k.trunkAt = std::move(trunkAt); }
  Over(const Over&) = delete;
  Over& operator=(const Over&) = delete;
};
/** What is laid over the back measured over the thighs and the shoulders too, not over the trunk alone, and moved by `draped`. `loose`: how far it stands off where thigh and trunk pull at it both and a hand further on: there a folded knee comes up through it. */
template <class F> auto over(Kit& k, F draw, double loose = 0) { const Over now(k, loose); return draw(); }
/** Where something is on the tail: its middle, the way it goes and the bone that moves it; of a band its outline as well. */
struct OnTail { Vec3 p, d; Skin skin; List<RingPoint> ring; };
/** The place `f` of the tail's length from its root. */
OnTail tailAt(Kit& k, double f);
/** The outline of the tail there and nothing else: near the rump a plane through a tail cuts the thighs too. */
List<RingPoint> tailRing(Kit& k, const OnTail& q, int n, double off);
/** A band round the tail, `wide` along it. */
OnTail tailBand(Kit& k, std::string_view channel, double f, double wide, double thick);
struct Cuff { Vec3 p, d; int side = 1; };
/** The four legs by a bone of theirs ('fore', 'hind' or 'all'), `f` of the way down it: the middle of a cuff, and the way the leg goes there. */
List<Cuff> cuffs(Kit& k, std::string_view which, int bone, double f);
struct SeatOptions { double ahead = 0, tilt = 0, up = 0; };
/** A matrix that seats a round thing of radius `r` on the skull: as low as the skull lets it, so that no light comes under it. */
Mat4 seat(Kit& k, double r, const SeatOptions& o = {});
struct BandOptions { double wide = 0, thick = 0; Of<double(const Vec3& p)> off; double dip = 0.3; };
/** Points down the breast and round it: a strap from side to side in front of the shoulders, `deg` to each side of the middle, at the height `y`. */
List<RingPoint> breastband(Kit& k, std::string_view channel, double y, double deg, const BandOptions& o);

}  // namespace fx::animals::felids
