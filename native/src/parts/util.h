// What garments are made of: bands, patches, seams, folds, sleeves, trouser legs, skirts.
#pragma once
#include "../core/bones.h"
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/rig.h"
#include "../core/tube.h"
#include "floor.h"
#include "skirt.h"
#include "types.h"

namespace fx::parts {

/** A tube of the body: the tube itself, or its name (`"torso"`, `"armL"`). */
class AnyTube {
  const Tube* own = nullptr;
  std::string_view name;
 public:
  AnyTube(const Tube& t) : own(&t) {}
  AnyTube(const char* n) : name(n) {}
  AnyTube(const Str& n) : name(n) {}
  AnyTube(std::string_view n) : name(n) {}
  AnyTube(TubeName n) : name(TUBE_NAMES[static_cast<int>(n)]) {}
  const Tube& in(const Ctx& c) const;
};

/** A place on a surface and the way out of it there (`Pt` of back.ts, and what `onHead` of hair.ts gives). */
struct Pt { Vec3 p, n; };

/** The gap of a piece from the body: a number, or by how far along it (k), the angle and the place on the tube. */
using Off = Of<double(double k, double theta, double t)>;
/** The same for what lies on a piece: a number, or by the angle and the place on the tube. */
using Over = Of<double(double theta, double t)>;
/** Something by the angle and the place on a tube, always a function: an ease, the fit of a garment. */
using Ease = Fn<double(double theta, double t)>;
/** A line over a tube: (t, theta) at `f` of its length. */
using Path = Fn<V2(double f)>;

/**
 * How far each clothing layer sits from the skin (reference metres). Keeping
 * to these means any top goes over any bottom, any jacket over any shirt, and
 * so on, without parts needing to know about each other.
 */
inline constexpr struct {
  /** underwear, tights, the hand part of gloves */
  double under = 0.004;
  /** trousers, shorts */
  double bottom = 0.008;
  /** boot shafts and glove cuffs: over trousers, under shirt sleeves */
  double boot = 0.0105;
  /** shirts */
  double top = 0.0125;
  /** jackets, hoodies, robes */
  double outer = 0.0165;
  /** plate armour */
  double armor = 0.027;
} LAYER;

/** A raised, rounded band around a tube: cuffs, hems, belts, straps. What `extra` says takes the place of the band's own. */
void band(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, double base, double height, const LoftOpts& extra = {});

/** 1 near a given angle, falling smoothly to 0 `width` radians away. */
double near(double theta, double centre, double width);

/** Torso angles: the character's left is 0°, front 90°, right 180°, back 270°. */
inline constexpr double FRONT = 90 * DEG, BACK = 270 * DEG;

/**
 * Distance from the skin of whatever top is worn, at the chest and collar.
 * Neckwear and anything else layered over "the top" should sit outside this.
 * Tops advertise their layer with the tags 'outer' and 'armor'.
 */
double topLayer(Ctx& c);

/**
 * How a part lies over a bust (Bust.span): a skin-tight top goes into the hollow between the two forms and under
 * them, a vest or a dress cut close ('fitted') nearly so, a shirt half way, a jacket bridges most of it and plate
 * all of it. Whatever is worn over the top lies the way the top does.
 */
double bustSpan(Ctx& c, std::string_view slot);

/** Like topLayer, but down the centre front, where open jackets show the shirt. */
double frontLayer(Ctx& c);

/** A private copy of a tube's skin weights at t. */
Skin skinAt(const Tube& tube, double t);

// ---- tailoring -----------------------------------------------------------------

/**
 * Wearing ease: a little extra gap that lets cloth hang between two torso
 * heights (by default hips to chest) instead of shrink-wrapping the waist,
 * while still showing the taper of the body underneath. Tops that
 * use the default carry the tag 'ease' so neckwear can lie on top of them.
 */
Ease torsoEase(Ctx& c, double amount = 0.28, Opt<double> t0 = {}, Opt<double> t1 = {}, double most = 0.011);

/** The ease of whatever top is worn (zero for fitted tops), for things lying on it. */
Ease topEase(Ctx& c);

/** A few hard-edged folds across a tube around one spot (elbows, knees): add to a loft offset. */
Ease creases(const Tube& tube, double at, double side, double depth = 0.004, double spread = 0.05, double pitch = 0.042);
/** Row density that is finer near one spot, for lofts that carry creases there. */
Fn<double(double t)> finer(const Tube& tube, double at, double base = 24, double reach = 0.11);

/** A raised seam or placket running along a tube at one angle. */
void ridge(Ctx& c, const Str& channel, const AnyTube& tube, double from, double to, double theta, double half, const Off& offset, double height = 0.002, const Of<double(double t)>& rows = 26);

/** A patch sewn onto a garment: pockets, flaps, belt loops, elbow patches. */
void patch(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, double th0, double th1, const Off& offset, double puff = 0.003, int steps = 5);

/**
 * A welt, piping or stitched edge drawn along a path of (t, theta) on a tube. `facets` are the columns of the loft it
 * lies on (Ctx.facets), where that has a hollow to cross: the line then runs over the loft's flat faces instead of
 * the rounder surface they stand for, which lies under them there.
 */
void piping(Ctx& c, const Str& channel, const AnyTube& tube, const Path& path, const Over& offset, const Of<double(double f)>& radius = 0.003, int n = 8, int cols = 5, const Opt<Facets>& facets = {});

// ---- shoulders -----------------------------------------------------------------

/**
 * How far the body's skin is lifted off the torso tube where the chest and the
 * back run out onto the arm (the same blend the body itself uses). `outP` takes where it is then, `past` how far past the arm's surface that is.
 */
Fn<double(double theta, double t, Vec3* outP, double* past)> shoulderLift(Ctx& c);

/** A point of cloth on the trunk with the shoulder's arc in it (`shoulderLift`): `off` over the skin as it runs out onto the arm. */
Fn<Vec3(double theta, double t, double off)> shoulderPoint(Ctx& c);

/** The body's skin by the left shoulder as the arc from the chest and the back onto the arm has it, on a grid of angles and heights of the trunk. */
struct ShoulderGrid { int W = 0, H = 0; Doubles th, t; List<Vec3> pos, nor; Doubles past; };
/** (one a build: it stays as long as the `Ctx`) */
const ShoulderGrid& shoulderGrid(Ctx& c);

/** Which way the shoulder's cloth faces at a place on the trunk, either side, out of the grid (false past its edges, where it has to be worked out). */
Fn<bool(double theta, double t, Vec3& out)> shoulderFacing(Ctx& c);

/** Where the seam of an armhole runs round the left arm, by the angle round it (x): over the top further in, so that it hangs straight when the arm does. */
double seamAt(const Dims& d, double th);

/**
 * How far from the middle of the left arm a garment's shoulder cloth is, `x` out along it and at an angle round it (0
 * where there is none): the one surface that the cap over the shoulder and the sleeve are both cut from, so that they
 * meet in the seam and nowhere go through each other. `gap`: the cloth's, by the place on the trunk and how far out.
 */
Fn<double(double x, double theta)> shoulderCloth(Ctx& c, const Fn<double(double theta, double t, double ax)>& gap);

struct SleeveOpts { Of<double(double t)> rows = 24; double lip = 0.006; int cols = 20; };
/**
 * A sleeve, from the seam of the armhole to `to` on the arm, `off` its gap. Draw the cloth of the shoulder first
 * (`shoulderCaps`): the root of the sleeve is cut from the same surface, and moves as that does. `rows` as in a loft.
 */
void sleeveTube(Ctx& c, const Str& channel, const Tube& tube, double to, const Ease& off, const SleeveOpts& o = {});

/** The seam of the armhole, drawn in `channel` where the shoulder's cloth (`shoulderCaps`) and the sleeve meet. `off` is the sleeve's gap. */
void armholeSeam(Ctx& c, const Str& channel, const Ease& off, double width = 0.0018, Opt<Side> only = {});

/**
 * The cloth over the point of each shoulder: it carries a garment's body round
 * onto its sleeve the way the skin runs from the chest onto the arm, so nothing
 * shows through when an arm is raised. `offset` is the sleeve's gap at the
 * shoulder, or a function of how far out along the arm the cloth is (a sleeve
 * that tightens down the arm must not let its cap show through); `top` keeps
 * it below a neckline. It ends just under the armhole's seam, where `sleeveTube` starts; `whole` runs it on under a
 * sleeve of another kind; `only` one side. Without a body in the channel it is cut from the body there is, and only the sleeve has the channel's colour.
 */
void shoulderCaps(Ctx& c, Str channel, const Of<double(double ax)>& offset, const Fn<double(double theta)>& top = {}, bool whole = false, Opt<Side> only = {});

// ---- drawn lines ---------------------------------------------------------------

/** The channel that carries a garment's drawn seams and fold lines. */
inline const ChannelDef INK{.label = "Seams & folds", .color = "#1b1613", .kind = "felt"};
/** Lines drawn on a garment, whatever their colour is: seams, pleats, stitches, and not the slits or holes that have the ink's black. */
bool drawnLine(const Str& channel, const Str& label);
/** The channel of a part whose cloth its inked lines run in: the first that is no ink. */
Opt<Str> clothUnder(const PartDef& def);

struct Stroke { double t0, t1, theta0, theta1; };
struct StrokeOpts {
  /** Widest half-width of the line (metres). */
  double width = 0.0026;
  /** false = an even line (a seam); true = a pen stroke that starts full and tapers out. */
  bool taper = true;
  /** Sideways bow of the line, in metres along the tube. */
  Opt<double> bow = {};
  Opt<int> n = {};
  /** The columns of the loft the lines lie on, for lines that cross a hollow in it (see piping). */
  Opt<Facets> facets = {};
};

/**
 * Lines drawn on a garment the way a comic artist inks them: seams as even
 * lines, folds as short strokes that start heavy and taper away. They are thin
 * cords lying in the cloth, so they export with the model and move with it.
 * Each stroke runs from (t0, theta0) to (t1, theta1) on the tube.
 */
void strokes(Ctx& c, const Str& channel, const AnyTube& tube, const Over& offset, const List<Stroke>& list, const StrokeOpts& o = {});

/** Strokes on the torso, mirrored left and right; angles are measured away from `centre`. */
void torsoStrokes(Ctx& c, const Str& channel, const Over& offset, const List<Stroke>& list, const StrokeOpts& o = {}, double centre = FRONT);

struct JointOpts { int count = 4; double reach = 0.05; double arc = 1.5; double width = 0.0026; };
/**
 * Fold lines fanning out of the crook of a joint: bunched together on the
 * inside of the bend, spreading as they run round the limb.
 */
void joint(Ctx& c, const Str& channel, const AnyTube& tube, double at, double side, const Over& offset, const JointOpts& o = {});

/** Teeth along an edge: 0 and 1 by turns, one to a column of a loft of `cols` over `span`, so a cut fringe keeps its points. */
inline double zig(double th, double th0, double span, double cols) { return mod(abs(round(((th - th0) / span) * cols)), 2); }

// ---- trousers ----------------------------------------------------------------

/** Pelvis shell from the crotch up to the waistband; returns the waist t. */
double seat(Ctx& c, const Str& channel, double offset, double rise = 0.035);

/** Both trouser legs from inside the hip down to a point on the leg tube. */
void trouserLegs(Ctx& c, const Str& channel, const Of<double(double sgn)>& to, const Of<double(double k, double theta, double t, double sgn)>& offset, double lip = 0.006, const Of<double(double t)>& rows = 26, Opt<bool> tear = {});

Cover seatCover(Ctx& c, double top);
List<Cover> legCover(double to);

/** Slip shorts in the skirt's own cloth, for wearing under skirts, dresses and robes: a stride can never show skin at the hip. A top draws them only where no bottom is worn. */
void underBriefs(Ctx& c, const Str& channel);
/** How far below the hip joint the legs of briefs reach: clear of the crease where the thigh leaves the body. */
inline constexpr double TRUNK = 0.15;
List<Cover> underBriefsCovers(Ctx& c);

// ---- skirts (their options are in skirt.h) -------------------------------------

/**
 * The flare of a long skirt worn as a slip: `flare` under a tunic, that ends above it; less than the gown's own under
 * a closed gown that ends near its hem; and none under one that comes down past it, where nothing of it is seen, so
 * it is not drawn: two skirts of one length show through each other, on the lap most of all. Tops are built before
 * bottoms, so `c.skirts` has the gown.
 */
Opt<double> slipFlare(Ctx& c, double hem, double flare);

/**
 * How much of their fullness wide trousers keep where a skirt hangs over them (1 where none does): less between the
 * legs, and least behind the knee, where the cloth of the skirt goes round in a wide bend and what is under it in a
 * narrow one. Whoever walked in a long robe and full trousers had a calf through the back of it.
 */
Fn<double(double sgn, double theta, double t)> hemmedIn(Ctx& c);

/** How much more room a skirt keeps over what is worn under it than over bare legs: bottoms say with a tag. */
double trouserRoom(Ctx& c, const SkirtOpts& o);

/**
 * How far out a skirt has to be, in a direction from the body's axis and at a height, to stay outside both thighs (0
 * where the thighs do not come into it): the two thighs there as one shape, with the skirt's `clear`, the room the
 * bottom under it asks for with a tag, and its `crease`.
 *
 * The room comes with the depth under the hip joints. A thigh turns about its joint, so in a stride it goes as far
 * as it is deep under it, and what cloth does not follow it has to be that far off: next to nothing at the joint,
 * where the cloth has only to be outside the trousers, and all of `clear` from 25 cm down. All of it from the joint
 * down was a shelf right round under the belt of every coat and robe.
 */
Fn<double(double cx, double cz, double y)> outsideThighs(Ctx& c, const SkirtOpts& o);

/**
 * A skirt hanging from the torso: skirts, dresses, robes, coat tails, tassets.
 * It always clears both thighs, whatever the body sliders say, and it is
 * weighted to the hips and both legs so it swings with a stride.
 */
void skirt(Ctx& c, const Str& channel, const SkirtOpts& o);

/**
 * What hangs over the skirts that are worn and moves with them (the panel of a belt, a long chain): a place by angle and
 * height (`y`, not how far down), `lift` off the outermost cloth there, with the weights of that cloth. Empty where no skirt is worn. (On a bone
 * of the belt it stays behind as soon as a leg comes forward, which in `Idle` is 7 cm already.)
 */
Sewn overCloth(Ctx& c);

/**
 * Fold lines drawn down a skirt: thin strips lying just outside the cloth at
 * the given angles, so the pleats stay visible in an export. With knife pleats,
 * `pleatLines` puts one on the crest of every `every`-th fold.
 */
void skirtLines(Ctx& c, const Str& channel, const SkirtOpts& o, const List<double>& angles, V2 range = {0.14, 0.9}, double width = 0.011);
List<double> pleatLines(const SkirtOpts& o, double every = 1, double shift = 0);

/** A row of rivets or studs round a tube at one height. */
void rivets(Ctx& c, const Str& channel, const AnyTube& tube, double t, const List<double>& angles, const Over& offset, double size = 0.0045);
/** Evenly spaced angles between two (inclusive). */
List<double> spread(double a0, double a1, int n);

}  // namespace fx::parts
