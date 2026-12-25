// Shoes and boots (src/parts/boots.ts), what those of other files are built from, and the hardware shared with the gloves.
//
// `boots::strap`, `boots::buckle` and `boots::sideBone` share their names with those of other files and are in `boots`; the rest is
// in `parts` itself, and can be said either way.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

// ---- hardware shared with the gloves -------------------------------------------

/** Pick a per-point skin for a sweep from a list as long as its path. */
Fn<Skin(const Vec3& pt, double f)> byIndex(List<Skin> skins, bool closed = false);

/** A small dome lying on a surface: rivets, snaps, eyelets. (`h`, its height: half of `r` if not said) */
void stud(Sink& sink, const Vec3& pos, const Vec3& normal, double r, const Skin& skin, Opt<double> h = {}, int rows = 2, int cols = 6);

struct LaceRow {
  Vec3 a, b;
  /** The surface midway between the eyelets, and its normal. */
  Vec3 m, n;
  Skin skin;
};
struct LacingOpts { double r = 0.0016, eye = 0.0032, lift = 0.004, bow = 0; };
/** Criss-cross lacing through two columns of eyelets, tied in a bow after the last row. `eyeCh` empty: no eyelets. */
void lacing(Ctx& c, const Str& laceCh, const Str& eyeCh, const List<LaceRow>& rows, const LacingOpts& o = {});

// ---- the shoe -------------------------------------------------------------------

enum class Toe : uint8_t { Round, Cap, Point, Long, Curl };

/** Boot legs sit just outside trouser hems so slim trousers tuck in cleanly. */
inline constexpr double SHAFT = LAYER.boot + 0.006;

struct BootSpec {
  /** Gap between the foot and the upper. */
  double off = 0;
  /** Shaft height above the ankle joint (reference metres). */
  double top = 0;
  /** Extra shaft height by angle around the leg (V-cuts, zigzags). */
  Fn<double(double theta)> topFn = {};
  /** Shaft gap from the leg; k runs from the top (0) down to the foot (1). */
  Of<double(double k, double theta)> shaftOff = SHAFT;
  /** The shaft narrows to this gap around the ankle bone, below any trouser hem. */
  double fit = LAYER.boot - 0.002;
  /** How far the front of the shaft sweeps forward into the vamp. */
  double throat = 0;
  /** Sole thickness under the ball of the foot. */
  double sole = 0;
  /** How far the sole sticks out past the upper. */
  double margin = 0;
  /** Heel height: the welt line climbs from the ball to the heel, which stands on a block. */
  double heel = 0;
  /** A notch cut out of a thick sole under the arch. */
  double arch = 0;
  /** Tread depth: the sole floats this far up and lugs reach the floor. */
  double lift = 0;
  /** Sole edge: smaller is squarer. */
  double crisp = 0.34;
  Toe toe = Toe::Round;
};

/** Reshape the front of a shoe. Works on finished positions, so uppers and soles agree. */
struct ToeWarp {
  Toe kind = Toe::Round;
  double cx = 0, z0 = 0, z1 = 0, len = 0;
  void operator()(Vec3& p) const;
};
ToeWarp toeWarp(const Ctx& c, double sgn, Toe kind);

/** Everything about one shoe that its pieces share. */
struct Shoe {
  Ctx& c;
  Side side;
  double sgn;
  BootSpec s;
  const Tube& foot;
  const Tube& leg;
  /** Foot size relative to the reference foot. */
  double ft;
  ToeWarp warp;
  double zc;
  double grow;
  /** Where the heel block ends. */
  double breast;
  double ball;
  /** t on the leg of the top of the shaft. */
  double top;
  Bone footBone;
  Bone legBone;
  /** t on the foot tube of a z measured on the reference foot. */
  double fz(double z) const { return foot.tOf(z * ft); }
  /** Angle on either tube from the outer side (0) over the top or front (90°) to the inner side. */
  double ang(double a) const { return sgn > 0 ? a : PI - a; }
};
Shoe shoe(Ctx& c, Side side, double sgn, const BootSpec& s);

/** Height of the welt line (the top of the sole) at a point along the foot. */
double soleTop(const Shoe& sh, double z);
/** Underside of the sole: on the floor under the heel and the ball, clear of it under the arch. */
double soleBottom(const Shoe& sh, double z);

/** A point on the upper (the shell of the foot), `extra` metres proud of it; `nrm` takes the way out there. */
Vec3 onUpper(const Shoe& sh, double t, double theta, double extra, Vec3* nrm = nullptr);

/** All of a foot shell that can show above the sole; its columns line up with a full turn of 16. */
inline constexpr V2 UNDER{-45 * DEG, 225 * DEG};

/** What a piece of a shoe says of its loft in place of what is usual for one: `Partial<LoftOpts>`, with what the shoes ask for. */
struct SomeLoft {
  Of<double(double theta)> from = {}, to = {};
  Of<double(double t)> rows = {};
  Opt<int> cols = {};
  Opt<double> steps = {};
  Opt<V2> theta = {};
  /** (only `shell` takes it: a shaft has `extra`) */
  Off offset = {};
  Opt<double> lipStart = {}, lipEnd = {};
  Opt<bool> tear = {};
  /** `{ ...usual, ...this }`. */
  LoftOpts over(LoftOpts usual) const;
};

/** A shell of the foot that sits down into the sole: the upper, or with a range a panel sewn onto it. */
void shell(const Shoe& sh, const Str& channel, double extra, const SomeLoft& o);

/**
 * The shoe upper, in one piece from heel to toe: thinned, pieces that end where the next begins keep other lines than
 * it does, and the upper opened across the toe. (Its underside is buried in the sole; a game build leaves that out.)
 */
void upper(const Shoe& sh, const Str& channel, double rows = 24);

/** A slab under the foot following its outline. `layer` picks part of its thickness (outsole, footbed). */
void sole(const Shoe& sh, const Str& channel, V2 layer = {0, 1});

struct RimPt {
  Vec3 p;
  double t = 0;
  /** z before the toe was reshaped. */
  double z = 0;
  Vec3 tan, nrm;
};
/** Evenly spaced points round the edge of the sole: from the heel up the +x side, round the toe and back. */
List<RimPt> rim(const Shoe& sh, int n, double out, const Fn<double(double z)>& height);
/** The part of the rim behind a z, in one run round the back of the heel. */
List<RimPt> heelPath(const Shoe& sh, int n, double out, const Fn<double(double z)>& height, double zMax);
/** A cord running right round the sole: the welt, a foxing stripe, a line of stitching. */
void rimLine(const Shoe& sh, const Str& channel, double out, const Fn<double(double z)>& height, double radius, int n = 30);
/** The welt: a stitched strip where the upper meets the sole. */
void welt(const Shoe& sh, const Str& channel, double radius = 0.003);
/** The lifts of a stacked heel: lines round the back of the heel block. */
void heelLines(const Shoe& sh, const Str& channel, const List<double>& fracs, double radius = 0.0011);

/** How long and deep a tread block is, from where to where up the sole's wall (its shares; `from` said, it need not stand on the floor), and at which z there are any. */
struct Lugs { double len = 0, depth = 0; Opt<double> from = {}; double to = 0.5; Fn<bool(double z)> zone = {}; };
/** Tread blocks standing out of the sole wall; by default from the floor up to half its height. */
void lugs(const Shoe& sh, const Str& channel, int n, const Lugs& o);
/** Bars of tread under the heel and the ball of a floating sole. */
void treadBars(const Shoe& sh, const Str& channel);

/** t on the leg of the shaft's top edge at an angle. */
double topAt(const Shoe& sh, double theta);
/** The shaft's gap from the leg: its own taper, pulled in around the ankle bone. */
double shaftGap(const Shoe& sh, double theta, double t);
/** The front of the shaft sweeps forward over the instep instead of meeting it at a right angle. */
void throat(const Shoe& sh, Vec3& p, double theta);
/** A point on the shaft, `extra` metres proud of it; `nrm` takes the way out there. */
Vec3 onShaft(const Shoe& sh, double t, double theta, double extra, Vec3* nrm = nullptr);
/** The boot leg, from its top edge down into the shoe; or with a range, a panel or band on it. */
void shaft(const Shoe& sh, const Str& channel, const Off& extra = 0, const SomeLoft& o = {});
/** A raised band round the shaft between two heights above the ankle. */
void shaftBand(const Shoe& sh, const Str& channel, double h0, double h1, double base, double height, const SomeLoft& o = {});
/** A rolled edge round the top of the shaft, following any scallops. */
void collar(const Shoe& sh, const Str& channel, double radius, double extra = 0, int n = 16);

/** A seam or line of stitching drawn across the upper along a path of (t, angle). */
void seam(const Shoe& sh, const Str& channel, const Path& path, double extra = 0.0004, double radius = 0.0012, int n = 8);
/** The same on the shaft: a path of (height above the ankle, angle). */
void shaftSeam(const Shoe& sh, const Str& channel, const Path& path, double extra = 0.0004, double radius = 0.0012, int n = 8);

struct Junction { double h = 0, z = 0; };
/** Where the front of the shaft lands on the instep: its height above the ankle and its z. */
Junction junction(const Shoe& sh);
/** A pair of eyelets either side of the instep. */
LaceRow footRow(const Shoe& sh, double z, double halfW, double extra);
/** A pair of eyelets either side of the shin, `h` metres above the ankle. */
LaceRow legRow(const Shoe& sh, double h, double halfW, double extra);
/** Eyelet rows from just behind the toe, up the instep and the shin to `hTop` above the ankle. */
List<LaceRow> laceRows(const Shoe& sh, double zFront, double hTop, double halfW, double pitch, double extra = 0.0006);
/** The tongue: a padded strip under the laces, from behind the toe to above the collar. */
void tongue(const Shoe& sh, const Str& channel, double zFront, double hTop, double halfW, double extra = 0.002, double flare = 0.006);
/** A loop of webbing or leather standing above the collar, for pulling the boot on. */
void pullLoop(const Shoe& sh, const Str& channel, double theta, double halfW = 0.007, double rise = 0.016, double drop = 0.024);
/** A strap round the shaft with a buckle on the outer side. */
void buckledStrap(const Shoe& sh, const Str& strapCh, const Str& buckleCh, double h, double width, double base = 0.0015, double at = 20 * DEG);

List<Cover> bootCovers(const Ctx& c, const BootSpec& s);

/** A cap sewn over the toes; z is on the reference foot. */
void toeCap(const Shoe& sh, const Str& channel, double z, double extra = 0.0022, double rows = 30);
/** A stiffener sewn round the back of the heel, cut back towards the top. */
void heelCounter(const Shoe& sh, const Str& channel, double zLow, double zHigh, double extra = 0.0022);
/** Where a ray from a point inside the foot leaves it: for straps that hug bare skin. */
Vec3 footEdge(const Shoe& sh, const Vec3& from, const Vec3& dir);

// ---- how the boots of this file are cut --------------------------------------------

const BootSpec& SNEAKERS();
const BootSpec& ANKLE();
BootSpec tallSpec(const Ctx& c);
BootSpec combatSpec(const Ctx& c);
BootSpec cowboySpec(const Ctx& c);
const BootSpec& SANDALS();
BootSpec plateSpec(const Ctx& c);
BootSpec furSpec(const Ctx& c);
const BootSpec& ELF();

namespace boots {

inline constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

/** (`caps`: unless said, wherever the strap is not closed) */
struct StrapOpts { bool closed = false; Opt<bool> caps = {}; int cols = 6; };
/** A flat strap swept along a path; its width runs along `across`. */
void strap(Sink& sink, const List<Vec3>& pts, const SkinAlong& skin, double halfW, double halfT, const Vec3& across, const StrapOpts& o = {});

/** A buckle: a wire frame with a prong, lying on a surface. `along` is the way the strap runs. */
void buckle(Sink& sink, const Vec3& pos, const Vec3& normal, const Vec3& along, double w, double h, const Skin& skin, double wire = 0.0013);

inline Bone sideBone(Side side, std::string_view n) { return boneOf(leftRight(side) + Str(n)); }

using parts::byIndex, parts::stud, parts::LaceRow, parts::LacingOpts, parts::lacing, parts::Toe, parts::SHAFT, parts::BootSpec, parts::ToeWarp, parts::toeWarp, parts::Shoe, parts::shoe;
using parts::soleTop, parts::soleBottom, parts::onUpper, parts::UNDER, parts::SomeLoft, parts::shell, parts::upper, parts::sole, parts::RimPt, parts::rim, parts::heelPath, parts::rimLine, parts::welt, parts::heelLines;
using parts::Lugs, parts::lugs, parts::treadBars, parts::topAt, parts::shaftGap, parts::throat, parts::onShaft, parts::shaft, parts::shaftBand, parts::collar, parts::seam, parts::shaftSeam;
using parts::Junction, parts::junction, parts::footRow, parts::legRow, parts::laceRows, parts::tongue, parts::pullLoop, parts::buckledStrap, parts::bootCovers, parts::toeCap, parts::heelCounter, parts::footEdge;
using parts::SNEAKERS, parts::ANKLE, parts::tallSpec, parts::combatSpec, parts::cowboySpec, parts::SANDALS, parts::plateSpec, parts::furSpec, parts::ELF;

}  // namespace boots

}  // namespace fx::parts
