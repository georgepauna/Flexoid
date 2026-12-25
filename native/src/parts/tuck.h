#pragma once
#include "../core/builder.h"

namespace fx::parts {

struct Ctx;

/** Trouser legs go into a boot that comes up over them: they lie close in it. Legs cut wide hang over a low one, as they are. */
void tuckLegs(Ctx& c, MeshBuilder& b);

/** What stands proud at the waist of trousers or a skirt, a button, a loop, lies flat under a top worn out over it. */
void tuckWaist(Ctx& c, MeshBuilder& b);

/** A collar goes under what is wound round the neck over it, or comes down over it from a hood. */
void tuckCollar(Ctx& c, MeshBuilder& b);

}  // namespace fx::parts
