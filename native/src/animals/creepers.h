#pragma once
#include "kit.h"

/**
 * What scorpions and centipedes share: a long body in plates that bends as a chain does.
 *
 * - `lay(p, bones, way)` sets a chain by which way each bone of it goes (degrees from how it is modelled, against what the
 *   chain hangs on), not by how much it turns against the one before: an arched tail, a body that rears up, a spiral.
 * - `plate` is one ring of armour, a little wider at its hind edge, where it lies over the next one. Draw them from the back
 *   forward. `seams` is the paint of one: its edge, its seam, its light.
 * - `lantern` hangs from a bone that is kept upright.
 */
namespace fx::animals::creepers {

/** Which way a bone goes: its front end up, to its left, its left side up; degrees from how it is modelled. */
struct Way { double up = 0, left = 0, roll = 0; };
/** A chain from its root outward, each bone brought to lie the way `way(i)` says, whatever the ones before it do. `from`: how the bone it hangs on lies. What was said of the bones before stays on top of it. */
APose& lay(APose& p, const List<Str>& bones, const Fn<Way(int i)>& way, const Way& from = {});

// ---- plates --------------------------------------------------------------------------------------------------------------------------------------
struct PlateOptions { double k = 0.003, e = 2.4, lip = 1.05; };
/** A ring of armour from `a` to `b` (front to back), `r` half as wide and high as it is: [side, up, down] at its front and at its hind edge, which stands out. */
void plate(Kit& k, const Str& part, const List<Str>& bones, const V3& a, const V3& b, const V3& r0, const V3& r1, const PlateOptions& o = {});
struct SeamOptions { double rim = 0.6, at = 0.72, dark = 0.75; };
/** The hind edge of a plate and the seam under it: `s` along the plate (0 to 1), `rim` the colour of the edge, how much of it. */
void seams(Spot& p, double s, const RGB& rim, const RGB& dark, const SeamOptions& o = {});
/** Scratches and old scars, 0 to 1: a few long strokes across the plates. */
double scars(const Spot& p, double seed);
/** Wear along the edges and dirt between: a plate that has seen things. */
inline double grime(const Spot& p, double size, double seed, double much = 0.5) { return edge(cloud(p.x, p.y, p.z, size, seed), 0.5 + (0.5 - much) * 0.4, 0.05); }

// ---- what hangs on them ------------------------------------------------------------------------------------------------------------------------------
/** A storm lantern hung by its ring from `top`, `r` half as wide as its roof: channels `iron`, `pane` (glass), `flame` (glow). Its foot is 2.5 r below. */
void lantern(Kit& k, const Vec3& top, double r, const Skin& skin, const Vec3& ahead = {0, 0, 1});

}  // namespace fx::animals::creepers
