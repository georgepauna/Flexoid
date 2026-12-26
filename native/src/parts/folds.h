#pragma once
#include "../base.h"

/**
 * The folds of cloth that hangs, in the faceted look. No picture of them lies on the cloth there, and they are no shape of
 * their own either: the triangles are as even as anywhere, and a fold is a run of lighter ones beside a run of darker
 * ones (`shade`, by the middle of each). It begins somewhere under the belt or the shoulder, widens downwards and ends, or
 * runs out at the hem; none is as long as the cloth. The cloth stands out by a finger's breadth where it is light, for the outline and the hem.
 */
namespace fx::parts::folds {

struct Folds {
  /** How many there is room for side by side, and whether the last is beside the first. */
  int n = 0;
  bool round = true;
  /** For each, the long one and the short one between it and the next, six numbers: where its middle is and how far that drifts on the way, where it begins and ends, how much there is of it (less than 0: dark on the other side), and how broad it gets. */
  Doubles of;
};
/** (Made once for each number, and kept.) */
const Folds& folds(int n, bool round = true);
/** By how a skirt hangs, close or full (a figure has one of the two for all its skirts: the cloth beneath lies in the folds of the cloth above); and a sleeve. */
inline constexpr int CLOSE = 13, FULL = 18, SLEEVE = 6;
/** Columns to a fold, for the cloth to have its shape. */
inline constexpr int COLS = 6;
/** What a fold does to the cloth at a place, `u` in folds across and `v` from where they may begin to where the longest end: 1 where it is lightest, -1 where it is darkest, 0 where there is none. */
double foldAt(const Folds& f, double u, double v);
/** How far down a skirt a height is, of which `belt` is the top and the ground the end. (Not by the skirt: a short one over a long one lies in the same folds.) */
double down(double belt, double y);
double across(int n, double theta);
/** How far the cloth stands out there, as a share of the most. */
double stands(double f);
/** How light a triangle is painted where a fold does `f`, and `much` of it shows. */
double shade(double f, double much);
/** What stands so far off an arm falls in folds: they go in from where it would stand, less than it stands off, so that what lies over it still does. */
double sleeve(double off, double theta, double v);
double wide(double off);

}  // namespace fx::parts::folds
