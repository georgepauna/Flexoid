// What hangs round a neck or down a chest hangs: a chain falls from the shoulders under its own weight and touches the
// body only where the body is in its way. So the trunk as it is dressed is kept as a table of how far out it stands
// round an upright axis, and a chain is let fall on that, link by link, until it is still.
#pragma once
#include "../core/builder.h"
#include "../core/math.h"
#include "../core/tube.h"

namespace fx::parts {

struct Ctx;

/** How far out the trunk stands with what is worn on it: by angle round an upright axis (as `theta`, from the left to the front) and height. */
class Trunk {
 public:
  static constexpr int NP = 72, NY = 78;
  static constexpr double DY = 0.008;
  /** Distance from the axis at each angle of each row; 0 where nothing is. */
  Floats r = Floats(NP * NY);
  double y0 = 0, z0 = 0, wide = 0;
  Trunk() = default;
  Trunk(double y0, double z0, double wide) : y0(y0), z0(z0), wide(wide) {}

  /** Lay the triangles of a surface over what is there: of two layers the outer one counts. Arms and sleeves are left out. */
  Trunk& lay(const Doubles& pos, const List<int>& idx);
  /** The outer of this and another, each counted the same on both sides of the middle: a chain hangs even over a coat that closes on one side. */
  Trunk with(const Trunk* other) const;
  /** How far a point is outside the surface, about, along the surface's own normal, which goes to `n`. */
  double off(const Vec3& p, Vec3* n = nullptr) const;
  /** A point brought out to `r` off the surface, if it is nearer or inside. */
  void put(Vec3& p, double r) const;
  /** How far forward the surface stands at a point of the front, x to the side and y up. */
  double front(double x, double y) const;
};

/** What a part that has been drawn adds to the trunk, for what is hung over it. */
Trunk clothOf(Ctx& c, const MeshBuilder& b);

/** The trunk as it is dressed: the skin with its muscle and bust, and over it the top that is worn, as it was drawn. (one a build: it stays as long as the `Ctx`) */
const Trunk& dressed(Ctx& c);

/** What hangs round the neck, as it hangs. */
struct Loop {
  /** Its points, the first at the nape, from there round the left side to the front and back by the right. */
  List<Vec3> pts;
  /** Which way is off the body at each. */
  List<Vec3> out;
  /** The place of the lowest point, in front (of an open one, where its left end is: the first point is its right end). */
  int low = 0;
  bool open = false;
};

struct LoopOpts { double low, r; double heavy = 0; int n = 32; double start = 0; double open = 0; double pin = 0; Opt<double> right = {}; };
/**
 * A chain, a cord or a ribbon round the neck, let fall until it is still: `low` is the height its lowest point hangs at,
 * `r` how thick it is (its middle stays that far off whatever is worn), `heavy` how much more its lowest point weighs
 * than the chain (a pendant draws it into a V, a bare chain hangs as a U). `open`: it is only laid round the neck, and
 * its two ends hang free, that far apart (`right`: the height of the right one, where it is another). `pin`: it is fastened on the shoulders that far from the middle, as a chain of
 * office is, and falls in a bow in front and behind.
 */
Loop loop(Ctx& c, const LoopOpts& o);

/** Something flat laid down the front: a line to place things along (`fallen`). */
struct Fallen {
  List<Vec3> p;
  /** The point at `f` of its length, `lift` off its line. */
  Vec3 at(double f, double lift = 0) const;
  /** Which way its face looks there. */
  Vec3 n(double f) const;
};
/** `fall` as a line to place things along. */
Fallen fallen(Ctx& c, const Of<double(double f)>& x, double y0, double y1, double r);

/**
 * The line something flat falls along down the front, from height `y0` to `y1` at `x(f)` to the side: drawn straight from
 * one high place of the body to the next, and plumb from the one that stands out furthest. `r`: how far off it stays.
 */
List<Vec3> fall(Ctx& c, const Of<double(double f)>& x, double y0, double y1, double r, int n = 12);

/**
 * The weights of a point of something that hangs down the chest: with the skin where it goes round the neck and lies on
 * the shoulders, on `Pendant` in front of them, which swings it off the chest, and from the middle of the chest down
 * on `PendantTip` where it is long.
 */
Skin hangs(Ctx& c, const Vec3& p, bool isLong = true);

struct Drop { Vec3 down, n; };
/** How a thing of a length hangs from a point in front of the chest: plumb, or as far out of plumb as the body under it pushes it. `n` is the way its face looks. */
Drop drop(Ctx& c, const Vec3& p, double len, double r);

/** A loop round the neck, drawn as a cord; its weights are `hangs`. */
void drawLoop(Ctx& c, const Str& channel, const Loop& l, double r, int cols = 6);

/** The weights of something that hangs from the belt at height `y`: with the hips where it is tied, on the bone it swings on (`BeltFront`, `LeftBelt`, `RightBelt`) from a finger's breadth below. */
Fn<Skin(const Vec3& p)> belted(Ctx& c, Bone bone, double y, double soft = 0.03);

}  // namespace fx::parts
