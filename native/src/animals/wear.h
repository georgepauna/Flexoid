#pragma once
#include "kit.h"

/** What nearly every animal can wear: a collar, a bandana, a blanket, a party hat. */
namespace fx { void bring_animals_wear(); }

namespace fx::animals {

/** The trunk's middle line from the hips to the chest, for cloth over the back: `from` and `to` 0 (the hips) to 1 (the shoulders). */
List<V3> backLine(Kit& k, double from = 0.05, double to = 0.95, int n = 6);
/** The same between two places along the body (reference units, `z` of the hinder and the fore end): for what has to reach past a girth. */
List<V3> backBetween(Kit& k, double from, double to, int n = 7);
/** A buckle on a strap: a frame of `size` at a point of it, facing `n`. */
void buckle(Kit& k, std::string_view channel, const RingPoint& at, double size, const Vec3& along, const SkinOpt& skin = {});
/** One flat piece of cloth with both its sides, each corner moved as the skin is there. */
void quad(Kit& k, std::string_view channel, List<Vec3> p);

}  // namespace fx::animals
