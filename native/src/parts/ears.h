// What is worn in an ear (src/parts/ears.ts), as other files use it.
#pragma once
#include "../core/ear.h"
#include "types.h"

namespace fx::parts {

inline ChannelDef EAR_METAL(const Str& color = "#c9a13c") { return {.label = "Metal", .color = color, .kind = "metal"}; }
inline ChannelDef EAR_STONE(const Str& color) { return {.label = "Stone", .color = color, .kind = "glass"}; }
/** Worn in one ear: what a part of this slot offers beside the pair. */
inline const Named<PartVariant> ONE_EAR{{"left", {.label = "In the left ear only"}}, {"right", {.label = "In the right ear only"}}};

/** An ear that wears something, as `earFrame` has it, with `P` a point of its outline (towards the rim, up, out of its face; the ear's own units), where its lobe is pierced and the faces of the lobe there. */
struct Lobe : EarFrame {
  double sgn = 1;
  Vec3 P(double back, double up, double out) const;
  Vec3 hole, front, behind;
};

/** The lobes the part being built hangs in: none under what covers the ears, one where it is made for one ear. */
List<Lobe> lobes(Ctx& c);

/**
 * Draws one piece of a jewel and says of it what a build that thins must know (`Sink.small`): how big the jewel reads
 * (reference metres), and the rows and columns of the piece's plainest solid, which stay where the jewel does.
 */
void jewel(Sink& sink, double reads, const Fn<void()>& draw, const List<int>& rows = {}, const List<int>& cols = {});

/** A hoop's plane: degrees turned to the front from the line of the post, and degrees its foot stands out from under the lobe. */
inline constexpr struct { double turn = -35, lean = 12; } HOOP;

}  // namespace fx::parts
