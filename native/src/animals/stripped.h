#pragma once
#include "kit.h"

namespace fx::animals {

/**
 * An animal whose hide has been taken, or whose feathers have (`AnimalConfig.stripped`): the same animal on the same
 * bones, for a game in which somebody has worked on it. Four legs, bats and snakes are skinned: flesh from behind the
 * head to the wrists and the hocks, and the head, the feet and the tail as they were. Birds are plucked: bare skin, and
 * the feathers of the head left. Nothing is taken from what swims, crawls or has arms, nor from a snail.
 */
enum class Bare { no, skinned, plucked };
Bare strippedAs(const SpeciesDef& d);

/** What it is made as then: the species' own word (`SpeciesDef.under`) over what was chosen. */
void underneath(const SpeciesDef& d, Traits& t);

/** The colours, and what they are where a configuration says none: `flesh`, `fat` and `sinew` of one that was skinned, `plucked` of a bird. */
const Rec<Str>& STRIPPED();

/** Takes away what grew on it, once the species has drawn it: hair and feathers where the hide is off. */
void strip(Kit& k, Bare how);

/** How far the hide or the feathers are off where the paint is asked, 0 to 1. */
double bareAt(const Spot& p, const Kit& k, Bare how);

/** The four colours as the paint mixes them. */
struct BareColors { RGB flesh{}, fat{}, sinew{}, plucked{}; };
BareColors bareColors(const Rec<RGB>& c);
/** The paint of what lies bare, `w` of it over the coat. */
void barePaint(Spot& p, Bare how, double w, const BareColors& c);

}  // namespace fx::animals
