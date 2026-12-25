#pragma once
#include "../base.h"
#include "../carry.h"
#include "../core/rig.h"

namespace fx::anim {

/**
 * Where a thing of a kind is usually carried at a place, on a body in plain clothes: where the first part that
 * keeps one there (or its mirror image, for the other side) would put it. A clip baked for a character whose
 * outfit has no such point sends the hand there.
 */
Opt<Kept> usualCarry(const Rig& rig, const CarryId& id, const Str& holds);

/** A place a clip was given, and whether the outfit gave it. */
struct Given { Kept kept; bool given = false; };
/** The place a clip takes its thing from on one body: the first of its places the outfit has with a thing of its kind, else where one is usually carried. */
Opt<Given> clipCarry(const ClipCarry& use, const Rig& rig, const List<Kept>& kept);

}  // namespace fx::anim
