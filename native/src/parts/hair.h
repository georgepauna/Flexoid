// Hair (src/parts/hair.ts): the scalp, the locks that are laid on it and hang from it, and what else a head carries.
//
// `hair::near`, `hair::fall`, `hair::stand`, `hair::smooth`, `hair::gapOf` share their names with those of other files and are in
// `hair`; the rest is in `parts` itself, and can be said either way.
#pragma once
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "types.h"
#include "util.h"

namespace fx::parts {

/** Degrees away from straight ahead, 0 (face) … 180 (back of the head). (Head angles: the character's left is 0°, front 90°, right 180°, back 270°.) */
double fromFront(double theta);

/**
 * The part of a hairstyle that hugs the skull: a hairline (head-tube t by
 * angle) and a thickness. Sizes are in head units (multiplied by the head
 * scale when drawn).
 */
struct Scalp {
  Fn<double(double theta)> line;
  Fn<double(double theta, double t, double k)> thick;
  /** Thickness of a cut edge along the hairline; without one the hair tapers into the head. */
  double lip = 0;
  /** The shell under the locks sits at this fraction of the thickness (1 = the shell is the hair). */
  double inner = 0.55;
  /** Mesh of the shell. */
  double rows = 14;
  int cols = 64;
  /** Hair that hangs past the skull: starts `a0` degrees from the front, below head t `top`. */
  struct Curtain { double a0, top, gap; };
  Opt<Curtain> curtain = {};
  /** Where locks from a parting are swept down over the brow, below the hairline (0 … 1 by angle): what goes round the head goes over them. */
  Fn<double(double theta)> drape = {};
  /** Light on the shell under the locks (1 = as the hair): dark where rows part and the scalp shows. Nought: not said. */
  double tone = 0;
  /** Unevenness of the hairline (head t). */
  double fringe = 0.006;
  /** A bald crown: the hair stops at this head t on the way up, and thins out into the skin there. */
  Fn<double(double theta)> top = {};
  /** Degrees from the front, to each side, where nothing grows at all (used with `top`). */
  double bare = 0;
};

/**
 * Styles are drawn against a reference head (landmarks at these head t) and
 * mapped onto the real head's landmarks, so they follow the face if it changes.
 */
inline constexpr std::pair<std::string_view, double> DESIGN[] = {{"chin", 0}, {"mouth", 0.2}, {"nose", 0.33}, {"ears", 0.42}, {"eyes", 0.455}, {"brow", 0.575}, {"hatLine", 0.7}, {"hairline", 0.76}, {"crown", 1}};

double remap(Ctx& c, double t, bool back = false);
/** Design head t → this head's t. */
double T(Ctx& c, double t);

/** Map a style onto this head and give it an uneven hairline. */
Scalp finish(Ctx& c, const Scalp& s);

/** The scalp of each style, by its id. */
Named<Fn<Scalp(Ctx& c)>>& SCALPS();

/** The sliders a hairstyle can offer (`PartSelection.shape`); each style names those that do something to it. */
inline const Named<PartShape> HAIR_SHAPE{
  {"length", {.label = "Length", .min = 0.5, .max = 1.6, .base = 1, .about = "How long the hair is, against the style as it is cut."}},
  {"volume", {.label = "Volume", .min = 0.4, .max = 1.8, .base = 1, .about = "How far it stands off the head: flat and thin to thick and full."}},
  {"line", {.label = "Hairline", .min = -1, .max = 1, .base = 0, .about = "Where it starts over the brow: low down to well back."}},
  {"locks", {.label = "Lock size", .min = 0.6, .max = 1.6, .base = 1, .about = "Many fine locks to a few broad ones."}},
  {"mess", {.label = "Tousled", .min = 0, .max = 2, .base = 1, .about = "Combed smooth to just out of bed."}},
  {"wave", {.label = "Waves", .min = 0, .max = 2.5, .base = 1, .about = "Straight to wavy."}},
  {"part", {.label = "Parting", .min = -1, .max = 1, .base = 0, .about = "Where it is parted, or which way it is combed: to the left (-1) or to the right (1) of the wearer."}},
  {"fringe", {.label = "Fringe", .min = 0.5, .max = 1.6, .base = 1, .about = "How far it comes down over the brow."}},
  {"tie", {.label = "Tied at", .min = -1, .max = 1, .base = 0, .about = "How high up the head it is tied."}},
};
/** One of `HAIR_SHAPE`. */
using HairTune = std::string_view;

/** Where a slider of the hair being worn stands (its base where the style does not offer it, or nobody moved it). */
double tune(Ctx& c, HairTune k);

struct LineSpec {
  double front, temple, burn, ear, behind, nape;
  /** Hair lies over the ears instead of being cut around them. */
  bool overEars = false;
};
/** A hairline from a few landmarks; cut around the ears whatever their size. */
Fn<double(double theta)> hairline(Ctx& c, const LineSpec& spec, double part = 0);

/** How far hair may stand off the head at head t: under a hat or hood it lies flat so the hat can sit on it. */
double limitAt(Ctx& c, double t);
double tuck(Ctx& c, double t, double off);

/** A crown is a close ring round the head: no lock may stand out through it (0 in the ring … 1 clear of it). */
double standAt(Ctx& c, double t);

/** True when nothing may stand up from the top of the head. */
bool flatTop(Ctx& c);

/** The scalp of the hair that is worn; null where there is none. (it stays as long as the `Ctx`) */
const Scalp* scalpOf(Ctx& c);

/**
 * How far the worn hair stands off the scalp at a point on the head (reference
 * metres, 0 where there is none). Headbands, straps and crowns use this to sit
 * on top of the hair rather than inside it.
 */
double hairOffsetAt(Ctx& c, double t, double theta);

/**
 * The same as something stiff or taut lies on it (a plate, a cord): it comes up onto the hair ahead of its edge and
 * goes over it in one line, where the hair itself starts with a step.
 */
double overHair(Ctx& c, double t, double theta, double wide = 0.13);

/** How far the outer end of the brow stands out of the head's tube, where the forehead turns to the temple: a cord or the arm of a pair of glasses goes over it. */
double browEnd(Ctx& c, double t, double theta);

/** The thickest the worn hair gets around the head at height t. */
double maxHairAt(Ctx& c, double t);

/**
 * Where hair goes down over the nape it lies on the skin of the neck, `off` clear of it: moves a point out to there and
 * says how far out over the skull that is (the skin there hangs partly from the neck, and so does the hair).
 */
double overNape(Ctx& c, Vec3& p, double off);
/** The weights of hair so far out over the skull at the nape (`overNape`). */
Skin napeWeights(Ctx& c, double out);

using HairWarp = Fn<void(Vec3& p, double k, double theta, double t)>;
void drawScalp(Ctx& c, const Scalp& s, const Str& channel = "main", const HairWarp& warp = {});

/** Top of the hair above the head's own surface (metres) at real head t; past the hairline it comes down onto the skin. */
double envAt(Ctx& c, const Scalp& s, double t, double th);

/** By how far along something it is (0..1), and which of its points that is. */
using Along = Fn<double(double f, int i)>;
/**
 * One chunky lock: a flattened, ridged blade along a path, closed at the root
 * and (where the width runs out) pointed at the tip. `N` is the way its top
 * faces at each point; `w` and `h` are half-width and half-height by f = 0..1.
 * `open`: without its underside, for a lock that lies on something: a thinned build would show it from within (`thinned`).
 */
void strand(Sink& sink, const List<Vec3>& C, const List<Vec3>& N, const Along& w, const Along& h, const SkinAlong& skinAt, double under = 0.45, bool open = false);

/** A lock that hair is combed after: its line, which way is out, half its width, half its height along it. */
struct Guide {
  List<Vec3> C, N;
  double w = 0;
  Doubles h;
  /** 1: it stands by itself, a tuft drawn to a point; 0: it is one with the locks beside it. */
  double tuft = 0;
  /** 1: it is cut, and the hairs of its sheets run on over its end for as much as they give out before it. */
  double cut = 0;
  /** It hangs, past where it lies on the head. */
  bool hangs = false;
  Fn<Skin(const Vec3& p, double f)> skin;
};
/** Draw locks (`lock`, `hangLock`, and what gives itself to `guide`) so that, where hair is hairs, they are combed into one. */
void groomed(Ctx& c, const Fn<void()>& draw, double mess = 1);
/** A lock of another making for `groomed`: true if it was taken, and is not to be drawn. */
bool guide(const Guide& g);

/**
 * Tight curls over what has been drawn into the hair since `from` (a place in its triangles): `many` of them,
 * each a small coil of a few hairs standing `out` of it with a radius `wide`. What is under
 * them goes dark.
 */
void frizz(Ctx& c, int from, int many, double wide, double out);
/**
 * What has come loose of hair that is tied up: a few thin locks from the temples down beside the face, no two of one
 * length. (The faceted look's: its outlines are of long points.)
 */
void wisps(Ctx& c, const Scalp& s);

/** A build with few triangles: fewer and broader locks, so that each keeps its bends. */
bool thinned(const Ctx& c);

/** Width and height of a lock along its length: full near the root, running out to a point. */
double lockW(double f);
double lockH(double f);

/** A lock lying on the head, from a root to a tip given in design head t and angle. Sizes in head units. */
struct LockSpec {
  double t0 = 0, th0 = 0, t1 = 0, th1 = 0;
  /** Half-width at its widest. */
  double w = 0;
  /** Half-height (default 0.42 of the width). */
  Opt<double> h = {};
  /** The root sits at this fraction of the hair's thickness, so the lock above covers it. */
  double root = 0.4;
  /** The tip stands this far off the hair. */
  double tip = 0;
  /** Extra lift in the middle. */
  double arch = 0;
  /** Sideways bow in the middle (radians round the head). */
  double bow = 0;
  /** The tip hangs (+) or is raised (-) by this much. */
  double drop = 0;
  double segs = 5;
  /** From this fraction of its length on it leaves the head and goes its own way, curling up by so much a step (0.1 to 0.5). */
  Opt<V2> fly = {};
  /** The way it takes, as the head's own t and angle, instead of the straight one from root to tip; and its half-width along it. */
  Fn<V2(double f)> way = {};
  Fn<double(double f)> wide = {};
  /** It is a thing by itself (a row of a braid), and no hair goes from it to the ones beside it. */
  bool whole = false;
};
void lock(Ctx& c, const Scalp& s, const LockSpec& o, const Str& channel = "main");

/** A ring of locks rooted at design head t, each running down to `len` lower or just past the hairline. */
struct Layer {
  double t = 0, n = 0, len = 0, w = 0;
  Opt<double> h = {};
  /** How far the tips may pass the hairline (design t). */
  double over = 0.03;
  double phase = 0;
};
/** Restyles a lock of a cover: it changes `o` (a = degrees from the front, sa = the same, signed: + is the character's right). False drops the lock. */
using Tweak = Fn<bool(LockSpec& o, double a, double sa, int layer, int i)>;
/**
 * Cover the scalp in overlapping rings of locks, the upper ones lying over the
 * roots of the lower. `tweak` restyles each lock or drops it.
 */
void cover(Ctx& c, const Scalp& s, const List<Layer>& layers, const Tweak& tweak = {});

/** Head above the jaw, then neck, then chest: hair resting on the shoulders stays there when the head turns. */
Skin hangSkin(Ctx& c, double y);

/** Hair tied at `root`: with the head at the tie, and from there down on the bones a tail swings on (`HANG_BONES`), the one behind or one at a side. */
Fn<Skin(const Vec3& p)> tailSkin(Ctx& c, const Vec3& root, double side = 0);

struct CurtainOpts {
  /** Degrees from the front where the curtain starts on each side. */
  double a0 = 0;
  /** Head t of the (hidden) top edge. */
  double top = 0;
  /** Height of the bottom edge above the floor, by degrees from the front. */
  Fn<double(double a)> bottom;
  /** Distance from the head (head units), by degrees from the front. */
  Of<double(double a)> gap;
  /** Thickness of the sheet (head units). */
  double thick = 0;
  /** Gap at the hidden top edge, growing to the full gap by head t `join` (so it emerges from under a scalp shell). */
  Opt<double> gapTop = {};
  Opt<double> join = {};
  /** Head t below which it stops following the skull and hangs straight. */
  double hang = 0.5;
  /** Pull the ends in (+) or flick them out (-). */
  double curl = 0;
  double rows = 8;
  double cols = 26;
  /** Only a band of the sheet, by how far down it lies (0 its top edge … 1 its bottom): a border on another sheet. */
  double from = 0;
  double to = 1;
  /** Hair: past the shoulders it lies on the back as wide as it hangs (`lieOn`), where a cloth spreads with them. */
  bool lies = false;
  /** Rigid to the head (helmets) instead of draping onto neck and chest. */
  bool rigid = false;
};

/** How far the nape stands off the neck where the skull runs into it, by angle and height: what goes up under a hood or a helmet keeps outside that. */
double napeAt(Ctx& c, double theta, double y);

/**
 * A thick sheet hanging from the head around the sides and back: bobs, long
 * hair, helmet skirts, veils. Open towards the face.
 */
void curtain(Ctx& c, const Str& channel, const CurtainOpts& o);

/**
 * How far the nose stands in front of the head's own surface at height y and
 * sideways distance x (reference metres): measured from the face's nose tip,
 * tapering up to the bridge between the eyes and down to the lip.
 */
double noseAt(Ctx& c, double y, double x = 0);

/** How far the lips stand out of the head at height y and at x off the middle: a mask clears them as it does the nose. */
double lipsAt(Ctx& c, double y, double x = 0);

/** Point on the head, pushed out along the normal (head units). */
Pt onHead(Ctx& c, double t, double theta, double out = 0);

inline const Named<ChannelDef> HAIR{{"main", {.label = "Hair", .color = "@hair", .kind = "hair"}}};
inline const Named<ChannelDef> HAIR_BAND{{"main", {.label = "Hair", .color = "@hair", .kind = "hair"}}, {"band", {.label = "Hair tie", .color = "#d9534a", .kind = "cloth"}}};

/** The sliders each style has, and where one stands if not at its usual base (`wave:0`: straight as it is cut, and can be waved). */
const Named<Str>& TUNES();

/** `more`: whatever else its definition says (where it belongs, who wears it): `{.filed = filed("sail-wasteland")}`. What it says takes the place of the style's own. */
void hairPart(const Str& id, const Str& label, const Fn<Scalp(Ctx& c)>& scalp, const Fn<void(Ctx& c, const Scalp& s)>& extra = {}, const Named<ChannelDef>& channels = HAIR, const Fn<HairWarp(Ctx& c)>& warp = {}, const PartDef& more = {});

// ---- cropped styles ----------------------------------------------------------

/** Rings of locks for a short cut, crown to nape. */
inline const List<Layer> CROP{
  {.t = 0.985, .n = 9, .len = 0.24, .w = 0.022, .h = 0.0065},
  {.t = 0.92, .n = 14, .len = 0.28, .w = 0.019, .h = 0.0065, .phase = 0.5},
  {.t = 0.81, .n = 18, .len = 0.28, .w = 0.0165, .h = 0.0055},
  {.t = 0.68, .n = 19, .len = 0.27, .w = 0.015, .h = 0.005, .phase = 0.5},
  {.t = 0.55, .n = 18, .len = 0.25, .w = 0.014, .h = 0.0045},
  {.t = 0.43, .n = 15, .len = 0.22, .w = 0.013, .h = 0.004, .phase = 0.5},
};

/** Which way hair with no middle parting is combed over: to one side as it is cut, across to the other as the slider goes. */
double side(Ctx& c);

// ---- styles that stand up ------------------------------------------------------

double bladeW(double f);

/** Puffs: 0 in the creases between them, 1 on top of each (cells in space). */
double puffs(double x, double y, double z);

// ---- tied back -----------------------------------------------------------------

Scalp tiedScalp(Ctx& c);

struct CombOpts { bool ends = false; int bumps = 0; double w = 0.007; };
/**
 * Hair combed to a tie: a lock from each root (the head's own t and angle), side by side and in one flow, each going the
 * shortest way over the skull and growing narrower as they come together (from the brow to a tie low down that way is back
 * over the crown, not round by the ears). `tie` may be a place for each; `ends`: they lie loose there, each to a point.
 * `bumps`: so many knots down each (a row braided to the scalp), all of one width `w`.
 */
void comb(Ctx& c, const Scalp& s, const List<V2>& roots, const V2& tie, double h = 0.0052, const CombOpts& o = {});
void comb(Ctx& c, const Scalp& s, const List<V2>& roots, const List<V2>& tie, double h = 0.0052, const CombOpts& o = {});

/** Hair drawn back to a tie at the back of the head, at design head t `tie`. */
void slicked(Ctx& c, const Scalp& s, double tie);

/** Hair parted down the middle, each half drawn to a tie of its own: at design head t `tie`, `a` radians round from the side towards the back. */
void parted(Ctx& c, const Scalp& s, double tie, double a);

double tailW(double f);

/**
 * A tail of hair: a few thick locks down one path, fanning apart and ending in
 * points at different lengths. `fan` is the direction they spread in.
 */
void tail(Ctx& c, const List<Vec3>& path, double r, const Vec3& fan, const SkinAt& skinAt, int count = 4);

/** Moves a point out of the torso until it stands `need` off its skin, the shortest way. */
void clearOf(Ctx& c, Vec3& p, double need);

/** Hair that hangs down behind lies on the back and on what is worn there: a point moved out to `off` clear of it. */
Vec3 offBack(Ctx& c, Vec3 p, double off);

/** A knot of hair wound round, standing on the head at `p` along `n`. */
void knot(Ctx& c, const Vec3& p, const Vec3& n, double r, double high = 0.86);

/**
 * A plait down a path: lobes laid over each other to left and right, growing slimmer to a tie and a tuft below it.
 * `side` is the direction the strands cross in.
 */
void plait(Ctx& c, const List<Vec3>& path, double r, const Vec3& side, const SkinAt& skinAt, bool loose = true, const Str& channel = "main");

/** How far whatever is worn on the chest and back stands off the skin, for hair that lies on it. */
double wornOver(Ctx& c);

// ---- long styles ----------------------------------------------------------------

/** Scalp thickness for styles with a curtain: thins where the curtain's front edge meets the face, and matches the curtain where it takes over. */
Fn<double(double th, double t)> drapedThick(double base, const Fn<double(double a)>& gap, double a0);

/** (`Scalp.drape`) From a parting down the middle, to both sides. */
double swept(double th);

double ends(double a);
double BOB_GAP(double a);
double LONG_GAP(double a);

/** Under a hat or hood the hanging hair starts flat and only fills out below the brim: `curtain(c, "main", underHat(c, {.a0 = 56, …}))` for what TypeScript spreads into the options. */
CurtainOpts underHat(Ctx& c, CurtainOpts o);

struct HangSpec {
  /** Angle round the head, and how far it wanders by the tip. */
  double th = 0;
  double sway = 0;
  /** Root on the scalp (design head t) and height of the tip above the floor. */
  double t0 = 0;
  double y1 = 0;
  double w = 0;
  Opt<double> h = {};
  /** The curtain it lies on: its gap by degrees from the front, where it starts, where it hangs free. */
  Fn<double(double a)> gap;
  double top = 0;
  double hang = 0;
  /** Extra distance from the head, so locks overlap each other. */
  double out = 0;
  /** Pull the end in (+) or flick it out (-). */
  double curl = 0;
  double segs = 8;
  /** Where its root is round the head, if it comes from a parting: it goes over from there to `th`. */
  Opt<double> th0 = {};
  /** Waves down its length: how far they swing (head units), and at the end how square it is cut (3 = to a point). */
  double wave = 0;
  double cut = 3.2;
  /** Round as a rope; and wound in ringlets this far out (head units), so many turns to its length. */
  bool rope = false;
  double coil = 0;
  double turns = 5;
};

double hangW(double f, double cut = 3.2);

/**
 * Hair past the shoulder lies on the chest or the back and on what is worn there: moves a point of it out to `off` clear
 * of that, straight forward or back, so that it hangs as wide as the head and does not spread with the shoulders.
 */
void lieOn(Ctx& c, Vec3& p, double off, bool front);

/** A long lock: it lies on the scalp from its root, then hangs past the head to a pointed end. */
void hangLock(Ctx& c, const Scalp& s, const HangSpec& o);

/** Locks all round a curtain, side by side; `part` brings those in front from a parting down the middle. (of `o` it sets `th`, `t0` and `y1` itself) */
void hangRing(Ctx& c, const Scalp& s, double count, double a0, const HangSpec& o, const Fn<double(double a)>& bottom, double uneven, bool part = false);

namespace hair {

using parts::FRONT, parts::BACK;

double near(double theta, double centre, double width);

/** Transform with +Y along `up`: for cones, spikes, tufts standing on a surface. */
Mat4 stand(const Vec3& pos, const Vec3& up, const V3& scale, const Vec3& zHint = Vec3(0, 0, 1));

/** Catmull-Rom through the points, `sub` steps per span. */
List<Vec3> smooth(const List<Vec3>& pts, int sub);

/** A curtain's gap as the hair's volume makes it. */
Fn<double(double a)> gapOf(Ctx& c, const Fn<double(double a)>& gap);

/**
 * Where hair ends that hangs from head t `top` down to `bottom`, longer or shorter by the slider. At the sides it stops on
 * the shoulder; behind it goes on down the back, and `front` lets what frames the face go on down the chest.
 */
Fn<double(double a)> fall(Ctx& c, double top, const Fn<double(double a)>& bottom, bool front = false);

using parts::fromFront, parts::Scalp, parts::DESIGN, parts::remap, parts::T, parts::finish, parts::SCALPS, parts::HAIR_SHAPE, parts::HairTune, parts::tune, parts::LineSpec, parts::hairline;
using parts::limitAt, parts::tuck, parts::standAt, parts::flatTop, parts::scalpOf, parts::hairOffsetAt, parts::overHair, parts::browEnd, parts::maxHairAt, parts::overNape, parts::napeWeights;
using parts::drawScalp, parts::envAt, parts::strand, parts::Guide, parts::groomed, parts::guide, parts::frizz, parts::thinned, parts::lockW, parts::lockH, parts::LockSpec, parts::lock, parts::Layer;
using parts::cover, parts::hangSkin, parts::tailSkin, parts::CurtainOpts, parts::napeAt, parts::curtain, parts::noseAt, parts::lipsAt, parts::onHead, parts::HAIR, parts::HAIR_BAND, parts::TUNES;
using parts::hairPart, parts::CROP, parts::side, parts::bladeW, parts::puffs, parts::tiedScalp, parts::comb, parts::slicked, parts::parted, parts::tailW, parts::tail, parts::clearOf, parts::offBack;
using parts::knot, parts::plait, parts::wornOver, parts::drapedThick, parts::swept, parts::ends, parts::BOB_GAP, parts::LONG_GAP, parts::underHat, parts::HangSpec, parts::hangW, parts::lieOn;
using parts::hangLock, parts::hangRing;

}  // namespace hair

}  // namespace fx::parts
