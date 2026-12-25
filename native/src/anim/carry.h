#pragma once
#include "../base.h"
#include "../carry.h"
#include "../core/rig.h"

namespace fx::anim {

/** Something worked out for a body, kept for the last few skeletons asked about on this thread (`Tag` keeps one such thing from another). */
template <class T, class Tag> T& ofBody(const Rig& rig) {
  struct Body {
    BodyParams params;
    double K;
    std::array<Vec3, BONE_COUNT> joints;
    T made;
  };
  static thread_local PerThread<List<std::unique_ptr<Body>>> mine;
  List<std::unique_ptr<Body>>& bodies = mine();
  for (const auto& b : bodies) if (b->K == rig.K && b->params == rig.params && b->joints == rig.joints) return b->made;
  if (bodies.size() >= 8) bodies.erase(bodies.begin());
  bodies.push_back(std::make_unique<Body>(Body{rig.params, rig.K, rig.joints, {}}));
  return bodies.back()->made;
}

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
