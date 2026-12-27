// Wounds and bandages on a figure that is already made (src/patch.ts). Each is cut out of the figure's own surface: a small pattern is
// laid on the triangles it falls on, and every piece of them that is under it is kept, a hair above where it was, on the same
// bones. So it lies on skin and on cloth alike, bends as they bend, and needs no picture and no shader of its own: what is
// soaked is the cloth's own weave, darkened. All that one figure has is one small mesh.
#pragma once
#include "game/data.h"

namespace fx {

/** Where a patch may be: one each side but for the head, the neck, the chest, the belly and the back, which take a side as well (a little to it). */
inline constexpr std::array<std::string_view, 12> PATCH_SITES{"head", "cheek", "neck", "shoulder", "chest", "belly", "side", "back", "upperArm", "forearm", "thigh", "shin"};
/** `cut`: a clean one. `gash`: long and torn. `stab`: small and deep. `graze`: several shallow ones side by side. `bandage`: linen round the limb. */
inline constexpr std::array<std::string_view, 5> PATCH_KINDS{"cut", "gash", "stab", "graze", "bandage"};
struct Patch {
  Str what;
  Str where;
  /** Its own left or right: 'L' or 'R'. */
  char side = 'L';
  /** A wound that bleeds: red, with runs down the skin, or cloth soaked round it; a bandage that has a spot come through. Without it a wound is open, pale and dry. */
  bool bleeds = false;
  /** How large, against the usual (1): 0.4 to 2. */
  double size = 1;
  /** How far along the limb or the body from the usual place, as a share of its length, down being more: -0.3 to 0.3. */
  double along = 0;
  /** How far round it from the usual place, in degrees, towards its own left. */
  double round = 0;
  /** How a cut lies, in degrees: 0 across the limb, 90 along it. Its seed says, unless given. */
  Opt<double> turn = {};
  /** No two seeds have the same edge. */
  double seed = 1;
};

/** How a person is, by what is seen of it. */
inline constexpr std::array<std::string_view, 3> HURTS{"whole", "hurt", "badly"};

/** Where on another body than a person's a patch may be, each side by itself; metres, in the figure as it was made. */
struct PatchPlace {
  Str where;
  char side = 'L';
  /** Inside, behind the middle of it; which way the blood runs there, as long as `along` counts; and which way it looks out. */
  V3 mid{}, down{}, out{};
  /** What a bandage goes round, where that is not `down`. */
  Opt<V3> round = {};
  /** The bones whose surface it may lie on, by their numbers; and how far from the middle that may be. */
  List<int> on = {};
  double reach = 0;
};
/** What a patch is laid on: one level of a figure as it was made, with what a build says of itself. */
struct Ground {
  double K = 1;
  bool faceted = false;
  Opt<V2> white;
  Opt<V3> tone;
  /** The figure, and its face where that moves. */
  List<const game::GameArrays*> meshes;
  /** Which of their vertices are skin (`bareOf`): a wound in anything else is a tear in it as well. */
  List<List<uint8_t>> bare;
  /** Where each bone turns, three numbers a bone, in metres. */
  Doubles joints;
  int lod = 0;
  /** Of an animal: its own places, in place of a person's joints. */
  Opt<List<PatchPlace>> places = {};
};

/** Which vertices of a mesh of a build are skin. */
List<uint8_t> bareOf(const game::GameArrays& a, const Opt<int>& skin);

/** What is made of some patches: a mesh for each of the ground's, none where nothing lies on it, and which of the patches found nothing to lie on. */
struct Patched {
  List<Opt<game::GameArrays>> meshes;
  List<int> missed;
};
/** Lay these on a level of a figure. */
Patched layPatches(const Ground& ground, const List<Patch>& patches);

/**
 * What somebody who is hurt, or badly hurt, has: patches for `layPatches`, the same for the same seed. Who is badly hurt has all
 * they had when they were hurt, and more: a game goes from the one to the other and nothing heals or moves.
 */
List<Patch> woundsOf(std::string_view how, bool bleeds = false, double seed = 1);

}  // namespace fx
