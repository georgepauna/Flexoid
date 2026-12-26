#pragma once
#include "../base.h"

/**
 * The folds of cloth that hangs, in the faceted look: no picture of folds lies on the cloth there, so they are its shape.
 * Each has a broad flank and a steep one, and stands out the more the broader it is; between two the cloth is painted
 * darker, for by a light from the front a fold has no dark side.
 */
namespace fx::parts::folds {

struct Folds {
  /** How many columns go round it: every crest and every hollow lies on one. */
  int cols = 0;
  /** By column: how far the cloth stands out there, as a share of what it does on a fold of the usual breadth. */
  Doubles out;
  /** By column: 0 in a hollow, 1 on a crest. */
  Doubles crest;
};
/** By the direction from the middle of the figure, for a skirt that hangs close and for a full one. A figure has one of the two for all its skirts: the cloth beneath lies in the folds of the cloth above. */
const Folds& CLOSE();
const Folds& FULL();
const Folds& SLEEVE();
/** `out` or `crest` in any direction. */
double foldAt(const Doubles& of, double theta);
/** How far a skirt stands out in its folds at a height, of which `belt` is the top and the ground the end. (Not by the skirt: a short one over a long one stands out as far as that.) */
double deep(double belt, double y);
/** How light cloth is painted where a fold is `k` of its depth. */
double hollow(double k, double crest);
/** What stands so far off an arm falls in folds: they go in from where it would stand, less than it stands off, so that what lies over it still does. */
double sleeve(double off, double theta);
double wide(double off);

}  // namespace fx::parts::folds
