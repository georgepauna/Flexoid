#pragma once
#include "clips/quadruped.h"
#include "kit.h"
#include "paint.h"
#include "pose.h"

/** What the wild dogs share: their legs and paws, the mouth, fur that lies in clumps, and the borders of a coat as fur draws them. */
namespace fx::animals::canids {

struct LegLook {
  /** How thick the legs are drawn (1: a forearm of 3 cm on a leg of a metre's animal), and the paws. */
  double u = 1;
  double paw = 1;
  /** The muscles of the shoulder and the haunch, and how much fur lies on them. */
  double bulk = 1;
  double fat = 0;
};
/** Four legs from the joints of `quadruped`: a flat shoulder and a round haunch on the trunk, dry shanks with a wrist, a heel and its tendon, and paws. */
void legs(Kit& k, const LegLook& o);
/** A paw: a pad and four long toes with their knuckles, the middle two ahead of the others. `u` 1 is 7 cm long. */
void paw(Flesh& f, const V3& at, const Str& bone, double u);
void pawClaws(Kit& k, double u, double len = 0.02);

struct MouthLook {
  /** In the head's own units (`k.local("Head", …)`): the end of the muzzle, its corner, how wide the lips are there and at the end. */
  double hs = 1;
  double tip = 0;
  double corner = 0;
  double y = 0;
  double drop = 0;
  double wide = 0;
  double end = 0;
  double fang = 1;
  bool bared = false;
};
/** Teeth above and below with the fangs ahead, and a tongue on the jaw. */
void mouth(Kit& k, const MouthLook& o);
/** Both eyes. The light in them is drawn flat on the ball, so that a lid can go over it. */
void eyes(Kit& k, const EyeOptions& o);
/** The leather of a nose: wide above, with its two nostrils and the groove between them. */
void nose(Kit& k, const V3& at, double r);

/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, -0.5 to 0.5, to be added to the place or the angle where one colour gives way to the next. */
double jag(const Spot& p, double gap, double seed = 0);
/** The same for a border across the form (a stocking's top, a tail's tip): teeth side by side round it. */
double fringe(const Spot& p, double n, double seed = 0);

/** `Kit::press` for a cloth of rows and columns: as near as its points lie to each other. With `nor`, the way out of it, the long locks too that stand far over it. */
void under(Kit& k, const Sheet& grid, const Sheet* nor = nullptr);
inline void under(Kit& k, const Sheet& grid, const Sheet& nor) { under(k, grid, &nor); }

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------------
struct Section {
  Pt c;
  /** The way through it, how far off the skin the cloth lies there, and which part of the way round it covers: degrees, 0 the top, by the left. */
  Pt z;
  double off = 0;
  Opt<V2> arc;
};
/** Drawn without pressing any fur: for what lies on cloth that has pressed it already, or where there is none. It takes as long as all the rest otherwise. */
template <class F> void onTop(Kit& k, F draw) {
  struct Back { Kit& k; MeshBuilder* fur; ~Back() { k.fur = fur; } } back{k, k.fur};
  k.fur = nullptr;
  draw();
}
/** `Kit::cover` over the shoulders and the haunches too, for a cloak: it hangs from them and goes where they go. */
Sheet cloak(Kit& k, std::string_view channel, const Pts& line, const CoverOptions& o);
struct DrapeOptions {
  double thick = 0;
  /** 0: three to a section. */
  int rows = 0;
  double cols = 30;
  Str hem;
  bool limbs = false;
  /** Default: `k.skinAt`. */
  Fn<Skin(const Vec3& p)> skin;
  Fn<double(double f, double a)> fold;
};
/** The points of a cloth's outside [row][column], and which way is out there. */
struct Draped { Sheet grid, nor; };
/** Cloth drawn round the body through sections of it: a hood, a sleeve, a cowl. */
Draped drape(Kit& k, std::string_view channel, const List<Section>& secs, const DrapeOptions& o);
struct LaidOptions {
  V2 r{};
  double thick = 0;
  Fn<double(double a)> shape;
  Pt up{0, 1, 0};
  double off = 0.003;
  double bulge = 0;
  Str hem;
  Opt<double> edge;
  SkinOpt skin;
  int rows = 5;
  double cols = 24;
  bool trunk = false;
};
/** Points of the outside of what is laid on a body, by place on it, -1 to 1. (It is of its kit, and goes with it.) */
struct Laid {
  Kit* k;
  Onto c;
  Vec3 x, y;
  V2 r;
  double off, bulge;
  bool trunk;
  RingPoint operator()(double u, double v, double lift = 0) const;
};
/** A piece laid on the body round a place: a plate, a patch, a flap. `shape` is its outline by the angle round it (0 to its own right, a quarter turn up), in units of `r`. */
Laid laid(Kit& k, std::string_view channel, const Pt& at, const LaidOptions& o);
/** Outlines for `laid`: with corners (`e` 2 round, 8 nearly a box), and a shield's, flat above and pointed below. */
inline Fn<double(double a)> boxed(double e = 5) { return [e](double a) { return pow(pow(abs(cos(a)), e) + pow(abs(sin(a)), e), -1 / e); }; }
double shield(double a);
/** A flat strap through points, its face to `n`. Moved as `k.skinAt` says, or `skin`. */
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& wide, double thick, const Pt& n, const SkinOpt& skin = {});
/** A cord wound about a tail or a horn: a band where a plane through `c` cuts what is no thicker there than `most`. Not `strap`, which would go round a thigh that is near. */
List<RingPoint> wound(Kit& k, std::string_view channel, const Vec3& c, const Vec3& z, double most, double wide, double thick, const Skin& skin);
/** A feather: its vane in two halves with a notch, and the quill. */
void feather(Kit& k, const Str& vane, std::string_view quill, const Vec3& root, const Vec3& dir, double len, double wide, const Vec3& flat, const Skin& skin, double droop = 0.15);
/** A bell with its slit and its tongue, hanging from `at`. */
void bell(Kit& k, std::string_view channel, std::string_view dark, const Vec3& at, double r, const Skin& skin);
/** Down over the breast from a place on it, `off` out from the skin. */
List<Vec3> hang(Kit& k, const Vec3& from, const Vec3& dir, double len, double off, int n = 5);
/** What the wolf and the fox share. */
List<WearDef> CANID_WEAR();

// ---- what wild dogs do ---------------------------------------------------------------------------------------------------------------------------
inline AnimalClip own(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {}) { return clipOf(label, kind, length, loop, std::move(fn), more); }
/** One of the plan's clips with something laid over it. */
AnimalClip over(const Str& name, const ClipFn& more);

/** How this one's tail goes when it sits and lies: degrees up at its root that bring it level, and how far it then comes round its left side. */
struct TailWays {
  double sit = 0;
  double sitRound = 0;
  double lie = 0;
  /** And so many more along its length: for a tail that hangs. */
  double curl = 0;
  /** So many degrees more at the root, by the sliders: a brush as thick as an arctic fox's would lie in the ground. */
  Fn<double(const Rec<double>& body)> more;
};
/** The tail brought round to the left over the ground, `deg` in all. `up` is how far it is turned up from how it is modelled: a tail that hangs has to be wound about another axis than one that lies out behind. `early`: most of it near the root, and straight on from there. */
void wind(APose& p, double deg, double up, double early = 0);
/** Curled up on the ground, `k` of the way: the back bent to the left, the legs folded in, the nose laid under the tail. */
void curl(APose& p, double k, const TailWays& tail);
/** The tail of one that sits: out level behind it, and round its left side. (Its hips lean back by 58 degrees.) */
void tailSeat(APose& p, double k, const TailWays& tail, const ClipContext& a);
/** The clips of the plan that a tail like theirs needs told otherwise, and those every wild dog has. */
OwnClips canidClips(const TailWays& tail);
/** How it carries its neck and its head, 0 where nothing is said. */
struct Carriage { double neck, head; };
inline Carriage M0(const ClipContext& a) { return {orElse(a.manner.neck, 0.0), orElse(a.manner.head, 0.0)}; }

}  // namespace fx::animals::canids
