// The cloth of a garment as a floor for what is sewn to it.
#pragma once
#include <span>

#include "../core/builder.h"
#include "../core/math.h"
#include "../core/rig.h"
#include "../core/tube.h"

namespace fx::parts {

/** The columns of a loft: the angle the first is at, and how far it is from one to the next (`Ctx.facets`). */
struct Facets { double from, step; };

/**
 * What is sewn to a garment lies on the garment as it is drawn: on its flat faces, not on the round surface they stand
 * for. The two are up to a millimetre or two apart, which is more than a stripe or an inked seam stands off, so one
 * laid on the round surface shows as dashes. A floor is a piece of cloth remembered for this: `lay` puts what comes
 * later in the same part on the face under it, by as much over it as it asks for, and moves it with the same bones.
 */
struct Floor {
  const Tube* tube = nullptr;
  Sink* sink = nullptr;
  LoftGrid grid;
  /** The gap the piece asked for: how far over it something is meant to be is told from this. */
  Fn<double(double theta, double t)> off;
  /** How much of the piece is still what is seen at a place (0..1): the body of a garment gives way to the cloth over its shoulder. */
  Fn<double(const Vec3& p)> seen;
  /** Where a second, rounder cloth may lie over the piece (0..1), and the angles of that cloth's columns. */
  Fn<double(const Vec3& p, double theta)> round;
  std::span<const double> cloth;
};

/** The part of the chest and the back where a garment's body gives way to the cloth over its shoulder (`shoulderCaps`): 0..1, `wide` metres further out for what has to be clear of the change. */
double capped(const Dims& d, const Vec3& p, double wide = 0);

/** How far round from the side the shoulder cloth reaches on the trunk, in how many columns; and the angles of those, both sides. */
inline constexpr struct { double sweep = 1.08; int cols = 26; } CAP;
inline constexpr std::array<double, 54> CAP_COLS = [] {
  std::array<double, 54> all{};
  for (int k = 0; k < 2; k++) for (int i = 0; i <= CAP.cols; i++) all[k * (CAP.cols + 1) + i] = (k ? PI : 0) + CAP.sweep * (double(2 * i) / CAP.cols - 1);
  return all;
}();

/** The piece that something `off` from the tube lies on there: the outermost one it is over (null where there is none). */
const Floor* under(const List<Floor>& floors, const Tube& tube, double theta, double t, double off);

/** Move a point that is `off` from the tube at (theta, t) to that far over the cloth it lies on, and give it that cloth's weights. */
void lay(const List<Floor>& floors, const Tube& tube, double theta, double t, double off, Vec3& p, Skin* skin = nullptr);

/** The weave of a piece runs on from the cloth it is cut from: each point of `grid` takes the texture that `f` has at its place on the tube. */
void runOn(const Floor& f, Sink& sink, const LoftGrid& grid);
/** The same for one point of a sink; `n` takes the way the cloth faces there. */
void weaveAt(const Floor& f, double theta, double t, Sink& sink, int vertex, Vec3* n = nullptr);

/** Remember a piece of cloth to lay things on, if it is big enough to be one. */
Opt<Floor> floorOf(const Tube& tube, Sink& sink, const LoftOpts& o, const LoftGrid& grid);

/** The weights of a piece on a tube that brings none of its own (`Ctx.held`): as `LoftOpts.skin`. */
using Held = Fn<void(Skin& s, double k, double theta, double t, const Vec3& p)>;

/**
 * A trim's loft, laid on what it is sewn to: with that cloth's columns, and its rows where it is long. `held`: the weights of a piece on this tube that brings none of its own (`Ctx.held`).
 * (what it gives back reads `floors` and `tube` as it is drawn)
 */
LoftOpts laid(const List<Floor>& floors, const Tube& tube, const LoftOpts& own, const Held& held = {});

/** Where a line over a tube crosses the edges of the faces it lies on: the places on it (0..1) that it needs a point at, with its own `n`. */
Doubles crossings(const List<Floor>& floors, const Tube& tube, const Fn<V2(double f)>& path, const Fn<double(double theta, double t)>& off, int n);

}  // namespace fx::parts
