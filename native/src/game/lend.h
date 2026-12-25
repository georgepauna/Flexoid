#pragma once
#include "../materials.h"
#include "../three/geometry.h"
#include "data.h"

namespace fx::game {

/**
 * What stands on a figure of a game build that is made: its arrays as geometries, for the skeleton, the face and the
 * hands to move and to be measured by. Its pictures stay where they are, in the `GameData`: a renderer takes them, and
 * the arrays as they are packed, from there.
 */
struct GameMesh {
  std::shared_ptr<Geometry> geometry;
  std::shared_ptr<Material> material;
};
struct GameBuild {
  GameMesh opaque;
  Opt<GameMesh> glass;
  /** With `GameOptions.face`: the face, which moves. */
  Opt<GameMesh> face;
  /** The kept things that are out, by carry point: stiff meshes in the thing's own frame, which show the figure's own atlas. */
  Named<GameMesh> things;
  GameStats stats;
};

/** The meshes of a build. */
std::shared_ptr<const GameBuild> gameMeshes(const GameData& data);

/** The meshes of a build for one character: its own, or with `share` those every character made of the same data has. The last to let go of them takes them with it. */
std::shared_ptr<const GameBuild> meshesOf(const std::shared_ptr<const GameData>& data, bool share);

}  // namespace fx::game
