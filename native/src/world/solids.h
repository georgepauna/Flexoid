#pragma once
#include "../three/scene.h"
#include "contact.h"

namespace fx::world {

/**
 * A box on something in the scene, wherever that stands now: a chair that is drawn in, the leaf of a door as it
 * swings. `at` is the middle of its bottom (default the thing's origin) and `size` its width, height and depth, in
 * the thing's own space. It turns with the thing about the vertical, as every `Solid` does.
 */
struct Mounted {
  std::shared_ptr<Object3D> on;
  V3 at{};
  V3 size{};
};

/** One thing of a world made of boxes: a solid that is where it is, or a box on something. It is the same thing for as long as it stands, so it is held by a pointer; made of either, `Solid{…}` or `Mounted{…}`, it is a new one. */
struct Entry : std::variant<std::shared_ptr<Solid>, std::shared_ptr<Mounted>> {
  using Either = std::variant<std::shared_ptr<Solid>, std::shared_ptr<Mounted>>;
  using Either::Either;
  Entry(Solid s) : Either(std::make_shared<Solid>(std::move(s))) {}
  Entry(Mounted m) : Either(std::make_shared<Mounted>(std::move(m))) {}
};
using Entries = List<Entry>;

/** Nearer than this is touching and no more: a thing lying on a table, a case standing on a shelf. */
inline constexpr double SKIN = 0.005;

/**
 * The world as boxes, for a game with no physics of its own to ask: what nobody walks through (`solids`), and the
 * answers to `sweep` and `overlap` for a thing in a hand. `entries` is read as it is at each call, so the scene adds
 * to it as the set changes; a `Mounted` entry is where its thing is now, and is not in the way of whoever carries
 * that thing, or is that thing. An entry stays the same object for as long as it stands (what is solid is the same
 * objects on every call). The ground is `ground`'s (default level at 0).
 *
 *     Cast cast({.terrain = solidWorld({table, Mounted{.on = chair, .size = {0.46, 0.45, 0.45}}})});
 *     auto set = std::make_shared<Entries>();     // one that changes: set->push_back(…), at any time
 *     const Terrain terrain = solidWorld(set);
 */
Terrain solidWorld(std::shared_ptr<const Entries> entries, const Terrain& ground = FLAT());
inline Terrain solidWorld(Entries entries, const Terrain& ground = FLAT()) { return solidWorld(std::make_shared<const Entries>(std::move(entries)), ground); }

/**
 * Whether a turned box is in a solid, and if so how deep (`depth`) and the shortest way out (`normal`,
 * from the solid to the box): the axis of least overlap of the two, as the separating-axis test finds it. A post is
 * the square round it, as it is underfoot.
 */
Opt<Hit> boxIn(const Box& box, const Solid& solid);

}  // namespace fx::world
