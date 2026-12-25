#pragma once
#include "Flexoid.h"

namespace fx {

struct ExportOptions {
  /** Which built-in animations to embed. Default: all of them; an empty list for none. */
  Opt<List<Str>> animations = {};
  /** Extra clips of your own to embed. */
  List<ClipPtr> extraClips = {};
  /** true → one binary .glb (default). false → .gltf JSON with embedded buffers. */
  bool binary = true;
  /** Write vertex tangents so every engine shades the normal maps identically. */
  bool tangents = true;
  /**
   * Write the face shapes as morph targets (`mouthOpen`, `blink`), for a mouth and eyelids that move in the
   * engine. Default: only if the character's `expression` is already in use.
   */
  bool face = false;
  /**
   * 'used' leaves out the finger bones that no vertex is weighted to, with
   * their animation tracks, and the tracks of the cape and of the helper
   * bones (`HELPER_BONES`) where the outfit hangs nothing on them. The
   * body's 22 bones, the cape's 4 and the 7 helpers always stay, so files of
   * different characters made alike have the same bones. Default: 'used' for
   * a game build made with `bones: 'few'` (72 bones), 'all' otherwise (90).
   */
  Opt<Str> bones = {};
  /** false leaves the face's normal map out: it is half the weight of a face and cannot be seen from a few metres. */
  bool faceNormalMap = true;
  /** Side of the painted face in the file, pixels: 256 is plenty at game distance. Default: as built (1024). Not for a game build, whose face is in its atlas. */
  Opt<int> faceResolution = {};
  /**
   * One mesh per material instead of one per colour channel: meshes that
   * differ in colour only go out as one, their colours in the vertices
   * (`COLOR_0`), a third to a quarter of the draw calls. The channels can no
   * longer be recoloured or hidden one by one in what loads the file. A game
   * build is one mesh already.
   */
  bool merge = false;
  /**
   * Smaller numbers: positions, normals and skin weights as 16-bit integers,
   * joints as bytes; about two thirds of the geometry's size, nothing to see.
   * The file then requires `KHR_mesh_quantization`, which three.js, Babylon,
   * Godot, Unity (glTFast) and Blender read.
   */
  bool quantize = false;
  /**
   * false leaves out the number that says which surface a vertex belongs to (`_INKID`; a byte,
   * stored as four). A game build and a merged mesh carry it so that an outline shader
   * of your own still draws lines between their pieces.
   */
  bool inkIds = true;
  /**
   * false writes the face shapes for every vertex of their mesh, for a loader that cannot read sparse
   * accessors. As it is, a .glb lists only the vertices a shape moves: on a game build, which is one
   * mesh, that is the difference between a few kilobytes and a third of the file.
   */
  bool sparse = true;
  /** Leave the meshes out: a file with the skeleton and the clips only, to share between bodies (see `exportClips`). The carry points and what the hands hold stay out too. */
  bool skeletonOnly = false;
  /**
   * The builds that things in its hands are from, where they are not its own: a pack of props (`&pack.data.game`), another
   * character (`other.gameBuild().get()`). In TypeScript such a thing has its picture and its colours on it; here the build
   * keeps them (`game/lend.h`), and a thing of a build that is not named goes into the file without.
   */
  List<const game::GameData*> lent = {};
};

/**
 * Export the character, in its current outfit, as glTF 2.0: skinned meshes on
 * one shared skeleton in the T-pose, PBR materials, and the animations as
 * clips. Opens in Blender, Unity, Godot, Unreal, three.js, Babylon…
 * What comes back is the file: a .glb, or with `binary` false the text of a .gltf.
 */
std::vector<uint8_t> exportGLTF(Flexoid& flexoid, const ExportOptions& options = {});

/** Export as a binary .glb. */
std::vector<uint8_t> exportGLB(Flexoid& flexoid, ExportOptions options = {});

/**
 * The clips alone, as a .glb that holds the skeleton and no mesh: one file for
 * every body with the same skeleton, so each person's file carries only their
 * mesh (`exportGLB(person, {.animations = List<Str>()})`).
 *
 * Two bodies have the same skeleton when their `stance().skeleton` is equal; then
 * the clips fit as they are. For a body of other proportions, pass each clip
 * through `fitClip` with the two stances. Every exported file carries its
 * stance in the Root node's extras (`extras.flexoid`), so a game can do this at load time.
 */
struct ExportClipsOptions {
  Opt<List<Str>> animations = {};
  List<ClipPtr> extraClips = {};
  Opt<Str> bones = {};
};
std::vector<uint8_t> exportClips(Flexoid& flexoid, const ExportClipsOptions& options = {});

}  // namespace fx
