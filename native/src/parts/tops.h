// What shirts, jackets, robes and dresses are cut from (src/parts/tops.ts), for the garments of other files too.
//
// `tops::Cut`, `tops::Fit` and `tops::overShoulder` share their names with those of other files and are in `tops`; the rest is in
// `parts` itself, and can be said either way.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

/** A line round the trunk: the place on the tube (t) by the angle. */
using Line = Fn<double(double theta)>;

namespace tops {

/** How a sleeveless top is cut: the line of its neck right round, over the shoulders, and the armholes, each a closed line of its own. */
struct Cut {
  Line neck;
  List<LoftHole> holes;
  /** The edge of each armhole, once round (f 0..1): t, theta. */
  List<Path> rims;
  /** The upper edge of the armhole at an angle, over the shoulder: what a strap there starts from (-1 where there is no armhole). */
  Line over;
};

/** The gap of a garment by the angle and the place on the tube. */
using Fit = Ease;

/** Cloth on the trunk that goes over the shoulders: laid on the skin as it runs out onto the arm. It gives `own` with its `offset` and `warp` set. */
LoftOpts overShoulder(Ctx& c, const Off& offset, LoftOpts own = {});

}  // namespace tops

/** The upper edge of a top: a line, and of a sleeveless one the whole `cut` it belongs to. Any line will do. */
struct StrapLine {
  Line line;
  std::shared_ptr<const tops::Cut> cut;
  StrapLine() = default;
  template <class F> requires(!std::is_same_v<std::decay_t<F>, StrapLine> && std::is_constructible_v<Line, F>) StrapLine(F&& f) : line(std::forward<F>(f)) {}
  double operator()(double theta) const { return line(theta); }
};

/** A round neckline that dips a little at the front. `depth` deepens the scoop (metres). */
Line neckline(Ctx& c, double depth = 0);

/** A V neckline, `depth` metres deep at the centre front. */
Line vneck(Ctx& c, double depth, double width = 0.75);

/**
 * Sleeveless top edge: straps over the shoulders, scooped for the neck and cut away for the arms. As a line it is the
 * upper edge of the front, the back and the sides under the arms; its `cut` is the whole of it, with the straps, which
 * `bodice`, `collarTrim` and `edging` draw. `strap`: how broad they are over the shoulder (metres).
 */
StrapLine strapLine(Ctx& c, double arm = 0.125, double front = 0.06, double back = 0.03, double reach = 1.0, double strap = 0.036);

/** A top on one strap, over the left shoulder (`line`): its edge comes down from there to `edge` on the right. */
StrapLine oneStrap(const StrapLine& line, const Line& edge);

struct LoHi { Line lo, hi; };
/** A band of cloth from `lo` to `hi` round the body that goes over the left shoulder: gathered there to the width of a strap (`line`), clear of the arm. */
LoHi overLeft(const StrapLine& line, const Line& lo, const Line& hi);

/** The torso part of a garment, from a hem height (t) up to a neckline. Sleeveless (`strapLine`), its armholes are cut through it. */
void bodice(Ctx& c, const Str& channel, double hem, const StrapLine& neck, const Off& offset, Opt<V2> theta = {}, double rows = 28, Opt<int> cols = {});

/** A cord round each armhole of a cut. */
void rims(Ctx& c, const Str& channel, const tops::Cut& cut, const tops::Fit& off, double radius);

/** A cord along the edge of a top: its neckline, and the armholes of a sleeveless one. */
void edging(Ctx& c, const Str& channel, const StrapLine& neck, double offset, double radius);

/** A ribbed band that follows a neckline, and binds the armholes of a sleeveless top. */
void collarTrim(Ctx& c, const Str& channel, const StrapLine& neck, double offset, double height = 0.014);

/** Sleeves on both arms, from inside the shoulder to a point on the arm tube. */
void sleeves(Ctx& c, const Str& channel, double to, const Off& offset, double lip = 0.006, double folds = 0);

struct FittedOpts { double tight = 0.004; double slack = 0.004; double folds = 0; };
/**
 * The gap of a fitted sleeve: full at the shoulder seam, close on the upper arm
 * and forearm, with the slack gathered behind the elbow in a few hard folds.
 */
tops::Fit fitted(Ctx& c, double base, const FittedOpts& o = {});

struct Halves { Str L, R; };
struct FittedSleeves { Opt<double> lip = {}; Str ink = {}; Line neck = {}; Opt<Halves> halves = {}; Str right = {}; };
/** Fitted sleeves on both arms, with their seams and fold lines drawn in the `ink` channel. `halves`: the channel of the body on each side, for a garment of two colours (`channel` is then the left sleeve's, `right` the other's). */
void fittedSleeves(Ctx& c, const Str& channel, double to, const tops::Fit& off, const FittedSleeves& o = {});

struct BodyLines { double front = 0; bool back = true; bool armpit = true; Opt<double> seam = {}; };
/** The lines a shirt body needs: side seams (up to `seam`, where an armhole is cut deeper than most), drag lines at the waist and out of the armpits. */
void bodyLines(Ctx& c, const Str& ink, const tops::Fit& off, double hem, const BodyLines& o = {});

struct BustLines { double gap = 0; bool under = true; };
/**
 * What a bust does to cloth that lies close on it: the pull across the hollow between the two forms, drawn as a few
 * lines that dip into it, and the turn of the cloth under each form. Nothing on what bridges the hollow (a jacket,
 * plate). Call it after the cloth is lofted: the lines lie on its faces. `gap` keeps the centre front clear, for a
 * placket or a zip; `under: false` leaves out the turn under the forms, where seams already draw it.
 */
void bustLines(Ctx& c, const Str& ink, const tops::Fit& off, const BustLines& o = {});

/** A shirt front: a buttoned placket from hem to neck. */
void placket(Ctx& c, const Str& channel, double t0, double t1, double offset, int count = 6);

/** A slanted welt pocket on each side of the front. */
void weltPockets(Ctx& c, const Str& channel, double t, const Over& offset, double at = 0.75, double length = 0.3);

/**
 * The variant of a sleeved top whose sleeves are rolled to the elbow (`PartDef.variants`), for a top with these tags:
 * long sleeves are half sleeves then, to whatever is worn on the forearm. `from`: the wear level at which the top rolls them
 * of itself. And where such a sleeve ends: just above the bend.
 */
Named<PartVariant> rolled(const List<Str>& tags, Opt<double> from = {});
double rolledTo(Ctx& c);
/**
 * A sleeve rolled up: a fat roll of two turns at `to`, the upper one proud of the lower, and the creases of the cloth
 * wound round it. `offset` is the sleeve's own there, `fat` how thick the cloth is (1: a shirt; more for homespun).
 * A torn sleeve has lost it.
 */
void sleeveRolls(Ctx& c, const Str& channel, const Str& ink, double to, double offset, double fat = 1);

/** Cuff bands near the wrist (or wherever the sleeve ends). */
void cuffs(Ctx& c, const Str& channel, double to, double offset, double width = 0.03, double height = 0.004);

List<Cover> armCover(double to);
Cover torsoCover(Ctx& c, double hem, double upTo);

/** Edge strips that close the cut of an open-front garment down to the layer beneath. */
void frontEdges(Ctx& c, const Str& channel, double hem, const Line& neck, double gap, double outer, double inner, const Ease& ease = [] { return 0.0; }, double rows = 28);

/** A row of buttons down the front, between two torso heights. */
void buttons(Ctx& c, const Str& channel, double t0, double t1, int count, double theta, double offset, double size = 0.008);

/** How `openFront` is cut. Of `sleeveTo`, `shirtSleeves`, `collar` and `shirtFront` nought is none. */
struct OpenFront {
  double hem = 0, gap = 0, offset = 0;
  double sleeveTo = 0;
  Opt<double> sleeveOffset = {};
  Line line = {};
  double shirtSleeves = 0;
  double collar = 0;
  bool hemBand = false;
  Str cuffChannel = "trim";
  Ease ease = {};
  double rows = 28;
  double shirtFront = 0;
  bool shirtTail = false;
};
/** The shared build of jacket, vest and coat: an open-front shell over a shirt. */
void openFront(Ctx& c, const OpenFront& o);

namespace tops {
using parts::Line, parts::StrapLine, parts::neckline, parts::vneck, parts::strapLine, parts::oneStrap, parts::overLeft, parts::bodice, parts::rims, parts::edging, parts::collarTrim;
using parts::sleeves, parts::fitted, parts::fittedSleeves, parts::bodyLines, parts::bustLines, parts::placket, parts::weltPockets, parts::rolled, parts::rolledTo, parts::sleeveRolls;
using parts::cuffs, parts::armCover, parts::torsoCover, parts::frontEdges, parts::buttons, parts::openFront;
}  // namespace tops

}  // namespace fx::parts
